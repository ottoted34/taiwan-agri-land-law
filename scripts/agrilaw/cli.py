"""Command line: python -m agrilaw.cli <command>
  sync --mode daily|weekly|technical|monthly|full [--only id,id]
  postprocess
  build             build web/public/data from data/
  check-health      exit 1 if the last successful sync is too old (used by watchdog)"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys


def retry_moj_only(log: dict) -> bool:
    """Only a complete, transient MOJ robots outage may defer failure to a fresh runner."""
    if log.get("postprocess", {}).get("error"):
        return False
    issues = [s for s in log["sources"] if (s["status"] != "ok" or s["rejected"] or s["failed"]) and not local_outage(s)]
    if len(issues) != 1:
        return False
    source = issues[0]
    if (source["source_id"] != "moj-law-api" or source["status"] != "failed" or
            source["rejected"] or source.get("requests") != 0 or not source.get("errors")):
        return False
    return all(re.fullmatch(
        r"https://law\.moj\.gov\.tw/api/ch/(?:law|order)/(?:json|xml): "
        r"robots\.txt unreachable for https://law\.moj\.gov\.tw: (?:ConnectionError|ConnectTimeout|ReadTimeout)",
        message) for error in source["errors"] for message in error.split("、"))


def local_outage(source: dict) -> bool:
    """縣市法規站整站暫時連不上時保留舊資料並警告。逾 50 小時未成功由 watchdog 開 Issue。"""
    return (source["source_id"].startswith("local-") and source["status"] == "failed" and
            not source["rejected"] and bool(source.get("errors")) and
            source["failed"] <= len(source["errors"]) and
            all(re.search(r"unreachable|ConnectionError|ConnectTimeout|ReadTimeout", e) and not re.search(r"HTTP \d{3}|SSLError", e)
                for e in source["errors"]))


def report_sync(log: dict) -> int:
    """Signal a failed source after persisting its log, even if other sources worked."""
    issues = []
    for source in log["sources"]:
        if local_outage(source):
            print(f"::warning::{source['source_id']} 暫時無法連線，沿用先前資料", file=sys.stderr)
        elif source["status"] != "ok" or source["rejected"] or source["failed"]:
            reason = next(iter(source["errors"]), "請查核來源紀錄")
            issues.append(f"{source['source_id']} {source['status']}，失敗 {source['failed']} 筆、"
                          f"拒收 {source['rejected']} 筆。{reason}")
    if log.get("postprocess", {}).get("error"):
        issues.append("索引關聯處理失敗，請檢查同步紀錄")
    if not log["sources"]:
        issues.append("本次沒有任何來源")
    for issue in issues:
        if os.getenv("GITHUB_ACTIONS") == "true":
            issue = "::error::" + issue.replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A")
        print(issue, file=sys.stderr)
    return 1 if issues else 0


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="agrilaw")
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("sync")
    s.add_argument("--mode", default="daily", choices=["daily", "weekly", "technical", "monthly", "full"])
    s.add_argument("--only", default="")
    s.add_argument("--strict", action="store_true", help="部分來源失敗也回傳非零代碼")
    sub.add_parser("postprocess")
    dg = sub.add_parser("diagnose")
    dg.add_argument("--out", default="../diagnostics")
    dg.add_argument("--max-pages", type=int, default=0)
    dg.add_argument("--probe", default="", help="space-separated URLs to evaluate instead of the RMIS list check")
    dg.add_argument("--follow", default="", help="regex of same-host links to follow one level when probing")
    sub.add_parser("build")
    h = sub.add_parser("check-health")
    h.add_argument("--max-age-hours", type=float, default=50)
    a = ap.parse_args(argv)
    if a.cmd == "sync":
        from .sync import Run
        log = Run(a.mode, only=[x for x in a.only.split(",") if x] or None).execute()
        print(json.dumps({"result": log["result"], "retry_moj": retry_moj_only(log), "sources": [{k: x[k] for k in ("source_id", "status", "added", "modified",
              "status_changed", "failed", "rejected")} for x in log["sources"]], "post": log.get("postprocess")},
              ensure_ascii=False, indent=1))
        if a.strict:
            return report_sync(log)
        return 0 if log["result"] != "failed" else 2
    if a.cmd == "diagnose":
        from pathlib import Path
        from .diagnose import probe, rmis_list
        if a.probe:
            print(json.dumps(probe(Path(a.out), a.probe.split(), a.follow), ensure_ascii=False, indent=1))
            return 0
        print(json.dumps(rmis_list(Path(a.out), a.max_pages or None), ensure_ascii=False, indent=1))
        return 0
    if a.cmd == "postprocess":
        from .postprocess import postprocess
        print(json.dumps(postprocess(), ensure_ascii=False, indent=1))
        return 0
    if a.cmd == "build":
        from .indexing import build
        print(json.dumps(build(), ensure_ascii=False, indent=1))
        return 0
    if a.cmd == "check-health":
        from .indexing import health
        ok, msg = health(a.max_age_hours)
        print(msg)
        return 0 if ok else 1
    return 1


if __name__ == "__main__":
    sys.exit(main())
