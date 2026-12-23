"""Polite HTTP client: identifies itself, honours robots.txt, rate-limits per host,
bounded retries, timeouts. It never tries to evade access controls."""
from __future__ import annotations

import email.utils
import threading
import time
import urllib.robotparser
from dataclasses import dataclass
from urllib.parse import urlparse

import requests
from requests.adapters import HTTPAdapter

UA = "taiwan-agri-land-law-bot/1.0 (+https://github.com/ottoted34/taiwan-agri-land-law)"
MAX_RETRY_AFTER = 60.0


class SourceError(Exception):
    kind = "error"


class RobotsDisallowed(SourceError):
    kind = "robots_disallowed"


class SourceUnavailable(SourceError):
    kind = "unavailable"


class BadContent(SourceError):
    kind = "bad_content"


@dataclass
class Response:
    url: str
    status: int
    content: bytes
    headers: dict
    text: str


def _parse_retry_after(value: str | None) -> float | None:
    if not isinstance(value, str) or not value:
        return None
    v = value.strip()
    if v.isascii() and v.isdigit():
        return max(1.0, min(float(v), MAX_RETRY_AFTER))
    try:
        dt = email.utils.parsedate_to_datetime(v)
        delta = dt.timestamp() - time.time()
        return max(1.0, min(delta, MAX_RETRY_AFTER))
    except (TypeError, ValueError, OverflowError):
        return None


class Client:
    def __init__(self, min_interval: float = 1.5, timeout: float = 30, retries: int = 2,
                 respect_robots: bool = True, session: requests.Session | None = None,
                 robots_timeout: float | None = None, robots_attempts: int = 3):
        self._session = session
        if session is not None:
            session.headers.update({"User-Agent": UA, "Accept-Language": "zh-TW,zh;q=0.9"})
        self.min_interval = min_interval
        self.timeout = timeout
        self.robots_timeout = robots_timeout or max(timeout, 60)
        self.robots_attempts = max(1, robots_attempts)
        self.retries = retries
        self.respect_robots = respect_robots
        self._next: dict[str, float] = {}
        self._robots: dict[str, urllib.robotparser.RobotFileParser | int | str] = {}
        self._meta_lock = threading.Lock()
        self._host_locks: dict[str, threading.Lock] = {}
        self._local = threading.local()
        self.requests_made = 0

    @property
    def s(self) -> requests.Session:
        # RMIS can clear its cookie jar on retry. Never share it between workers.
        if self._session is not None:
            return self._session
        if not hasattr(self._local, "session"):
            session = requests.Session()
            adapter = HTTPAdapter(pool_connections=16, pool_maxsize=16)
            session.mount("https://", adapter)
            session.mount("http://", adapter)
            session.headers.update({"User-Agent": UA, "Accept-Language": "zh-TW,zh;q=0.9"})
            self._local.session = session
        return self._local.session

    @property
    def parallel_safe(self) -> bool:
        return self._session is None and type(self).get is Client.get

    def _host_lock(self, host: str) -> threading.Lock:
        with self._meta_lock:
            lock = self._host_locks.get(host)
            if lock is None:
                lock = threading.Lock()
                self._host_locks[host] = lock
            return lock

    def thread_requests(self) -> int:
        return getattr(self._local, "requests", 0)

    def robots_allowed(self, url: str) -> bool:
        if not self.respect_robots:
            return True
        p = urlparse(url)
        host = f"{p.scheme}://{p.netloc}"
        with self._host_lock(f"robots:{p.netloc}"):
            if host not in self._robots:
                rp = urllib.robotparser.RobotFileParser()
                reason = ""
                for attempt in range(self.robots_attempts):
                    try:
                        r = self.s.get(host + "/robots.txt", timeout=self.robots_timeout)
                        if r.status_code == 200:
                            rp.parse(r.text.splitlines())
                        elif r.status_code in (401, 403):
                            self._robots[host] = r.status_code
                            break
                        elif r.status_code not in (404, 410):
                            raise requests.HTTPError(response=r)
                        else:  # 404/410 -> no restrictions published
                            rp.allow_all = True
                        self._robots[host] = rp
                        break
                    except requests.RequestException as exc:
                        reason = f"HTTP {exc.response.status_code}" if exc.response is not None else type(exc).__name__
                        if attempt + 1 < self.robots_attempts:
                            delay = None
                            if exc.response is not None and exc.response.status_code in (429, 503):
                                delay = _parse_retry_after(exc.response.headers.get("Retry-After"))
                            time.sleep(delay or 5 * (attempt + 1))
                else:
                    self._robots[host] = reason
            rp = self._robots[host]
        if isinstance(rp, str):
            raise SourceUnavailable(f"robots.txt unreachable for {host}: {rp}")
        if isinstance(rp, int):
            return False
        return rp.can_fetch(UA, url)

    def request_once(self, url: str, timeout: float, data: dict | None = None) -> requests.Response:
        """One attempt, including non-HTML probes and catalogue lookups."""
        if not self.robots_allowed(url):
            p = urlparse(url)
            rp = self._robots.get(f"{p.scheme}://{p.netloc}")
            reason = f"robots.txt HTTP {rp}" if isinstance(rp, int) else "robots.txt rule"
            raise RobotsDisallowed(f"{reason}: {url}")
        host = urlparse(url).netloc.lower()
        with self._host_lock(host):
            wait = self._next.get(host, 0) - time.monotonic()
            if wait > 0:
                time.sleep(wait)
            self._next[host] = time.monotonic() + self.min_interval
            r = self.s.get(url, timeout=timeout) if data is None else self.s.post(url, data=data, timeout=timeout)
            with self._meta_lock:
                self.requests_made += 1
            self._local.requests = self.thread_requests() + 1
            if r.status_code in (429, 503):
                delay = _parse_retry_after(r.headers.get("Retry-After"))
                if delay:
                    # Other collectors on this host must also respect the server's pause.
                    self._next[host] = max(self._next[host], time.monotonic() + delay)
            return r

    def get(self, url: str, timeout: float | None = None, expect_html: bool = False) -> Response:
        err: Exception | None = None
        for attempt in range(self.retries + 1):
            try:
                r = self.request_once(url, timeout or self.timeout)
                if r.status_code in (429, 500, 502, 503, 504):
                    err = SourceUnavailable(f"HTTP {r.status_code} {url}")
                    delay = _parse_retry_after(r.headers.get("Retry-After")) if r.status_code in (429, 503) else None
                    if delay is None and attempt < self.retries:
                        time.sleep(3 * (attempt + 1))
                    continue
                if r.status_code >= 400:
                    raise SourceUnavailable(f"HTTP {r.status_code} {url}")
                enc = r.encoding
                if not enc or enc.lower() == "iso-8859-1":
                    enc = r.apparent_encoding or "utf-8"
                text = r.content.decode(enc, "replace") if expect_html else ""
                if expect_html and "<html" not in text[:5000].lower():
                    raise BadContent(f"not HTML: {url}")
                return Response(r.url, r.status_code, r.content, dict(r.headers), text)
            except requests.RequestException as e:
                err = SourceUnavailable(f"{type(e).__name__}: {url}")
                if attempt < self.retries:
                    time.sleep(3 * (attempt + 1))
        raise err or SourceUnavailable(url)
