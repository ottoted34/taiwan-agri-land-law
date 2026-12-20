"""Monthly source audit: re-checks every registered source's reachability and robots policy,
so a source that was blocked or offline is automatically re-evaluated instead of being
abandoned forever. It never downloads content from sources that disallow robots."""
from __future__ import annotations

import requests

from ..http import SourceUnavailable
from ..paths import CONFIG
from ..util import load_yaml, now_iso
from .base import CollectResult, Collector


class SourceAudit(Collector):
    source_id = "source-audit"
    kind = "audit"

    def collect(self, mode: str) -> CollectResult:
        res = CollectResult(self.source_id, self.kind)
        reg = load_yaml(CONFIG / "sources" / "registry.yaml")["sources"]
        for src in reg:
            url = src.get("probe_url") or src.get("url")
            if not url:
                continue
            entry = {"source_id": src["id"], "url": url, "checked_at": now_iso()}
            try:
                allowed = self.client.robots_allowed(url)
                entry["robots_allowed"] = allowed
                if allowed:
                    r = self.client.s.get(url, timeout=30)
                    self.client.requests_made += 1
                    entry["http_status"] = r.status_code
                    entry["reachable"] = r.status_code < 400
                else:
                    entry["reachable"] = None
            except SourceUnavailable as exc:
                entry.update(robots_allowed=None, reachable=None, error=str(exc))
            except requests.RequestException as exc:
                entry.update(reachable=False, error=type(exc).__name__)
            res.records.append(entry)
        res.requests = self.client.requests_made
        return res
