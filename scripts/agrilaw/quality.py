"""Read-only checks for the sync report. Shared document numbers are not proof of duplication."""
from __future__ import annotations

from collections import defaultdict

from .util import normalize_docno, roc_to_iso, subject_key
from .verification import public_url


def inspect_records(records: list[dict], audit: dict) -> dict:
    numbers = defaultdict(list)
    identities = defaultdict(list)
    issues = {name: [] for name in (
        "shared_docno", "duplicate_identity", "conflicting_dates", "date_text_mismatch",
        "missing_from_listing", "invalid_source_url", "unreachable_probes", "unverified_probes",
    )}
    for r in records:
        rid, day = r["id"], r.get("date")
        no = normalize_docno(r.get("docno") or "")
        if no:
            numbers[no].append((rid, day))
            title = subject_key(r.get("subject") or "")
            if day and title:
                identities[no, day, title].append(rid)
        parsed = roc_to_iso(r.get("date_text"))
        if day and parsed and day != parsed:
            issues["date_text_mismatch"].append({"id": rid, "date": day, "parsed": parsed})
        if r.get("source_missing_since"):
            issues["missing_from_listing"].append(rid)
        if "course_summary" not in r.get("flags_in", []):
            sources = r.get("sources") or []
            if not sources or any(not public_url(s.get("url")) for s in sources):
                issues["invalid_source_url"].append(rid)

    for no, group in sorted(numbers.items()):
        if len(group) < 2:
            continue
        ids = sorted(rid for rid, _ in group)
        issues["shared_docno"].append({"docno": no, "ids": ids})
        dates = sorted({day for _, day in group if day})
        if len(dates) > 1:
            issues["conflicting_dates"].append({"docno": no, "dates": dates, "ids": ids})
    for (no, day, _), ids in sorted(identities.items()):
        if len(ids) > 1:
            issues["duplicate_identity"].append({"docno": no, "date": day, "ids": sorted(ids)})

    # Use the existing monthly audit. A robots restriction is not a dead link.
    for probe in audit.get("results", []):
        if probe.get("reachable") is True:
            continue
        key = "unreachable_probes" if probe.get("reachable") is False else "unverified_probes"
        issues[key].append({k: probe.get(k) for k in ("source_id", "http_status", "robots_allowed", "error")})
    return {"records": len(records), "audit_at": audit.get("checked_at"),
            "counts": {k: len(v) for k, v in issues.items()}, "issues": issues}
