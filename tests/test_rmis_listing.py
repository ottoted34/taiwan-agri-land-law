from agrilaw.collectors.rmis import BASE, RmisInterpretations
from agrilaw.http import SourceUnavailable
from fakeclient import FakeClient


def page_html(page, last=174):
    start = (page - 1) * 10
    rows = "".join(f'<a id="lvList_hlkEdit_{i}" href="NewsDetail.aspx?id={start+i}">回饋金</a>'
                   for i in range(10))
    return f'<html><a href="NewsList.aspx?page={last}">末頁</a>{rows}</html>'


def listing(fetch):
    def respond(url):
        page = int(url.split("=")[-1]) if "=" in url else 1
        return fetch(page)
    client = FakeClient({BASE + r"NewsList.aspx.*": respond})
    return RmisInterpretations({}, client).collect("weekly"), client.calls


def test_recover_block_from_page_21(data_dir):
    attempted = set()

    def fetch(p):
        if 21 <= p <= 23 and p not in attempted:
            attempted.add(p)
            if p == 22:
                raise SourceUnavailable("network")
            return "<html></html>"
        return page_html(p)

    res, calls = listing(fetch)
    assert res.status == "ok" and res.complete and not res.errors
    assert len(res.extra["listed_keys"]) == 1740
    assert len(calls) == 177 and calls[23].endswith("page=21")
    assert not res.records  # fee rows stay out of the detail queue


def test_persistent_block_stops_without_fetching_the_whole_archive(data_dir):
    res, calls = listing(lambda p: page_html(p) if p <= 20 else "<html></html>")
    assert len(calls) == 20 + 4 * 3
    assert res.status == "partial" and not res.complete and not res.records
    assert "154 頁" in res.errors[0]


def test_repeat_or_short_page_is_not_complete(data_dir):
    for broken in (page_html(1, 4), page_html(2, 4).replace("lvList_hlkEdit_0", "missing")):
        res, _ = listing(lambda p: broken if p == 2 else page_html(p, 4))
        assert res.errors and not res.complete
        assert len(res.extra["listed_keys"]) == 30


def test_weekly_failure_survives_daily_window_and_triggers_repair(data_dir):
    from collections import Counter
    from agrilaw.collectors.base import CollectResult
    from agrilaw.sync import Run

    sid = "rmis-interpretations"
    run = Run("weekly", client=FakeClient())
    run.status[sid] = {"last_success": "2025-01-01T00:00:00+08:00"}
    run.record_source(sid, CollectResult(sid, "interpretation", status="partial", complete=False), Counter())
    status = run.status[sid]
    assert status["last_success"].startswith("2025")
    assert status["listing_retry_after"] > run.started
    run.mode = "daily"
    _, daily = run._collect_one(sid)
    run.record_source(sid, daily, Counter())
    assert not daily.extra["full_crawl"] and "listing_retry_after" in status
    run.started = status["listing_retry_after"]
    _, recovered = run._collect_one(sid)
    run.record_source(sid, recovered, Counter())
    assert recovered.extra["full_crawl"] and recovered.complete
    assert "listing_retry_after" not in status and status["last_full_listing"]


def test_health_detects_stale_archive_despite_daily_success(data_dir):
    from agrilaw import paths
    from agrilaw.indexing import health
    from agrilaw.sync import PLANS
    from agrilaw.util import now_iso, write_json
    status = {sid: {"last_success": now_iso()} for sid in PLANS["daily"]}
    status["rmis-interpretations"]["last_full_listing"] = "2020-01-01T00:00:00+08:00"
    write_json(paths.META / "source-status.json", status)
    ok, message = health(50)
    assert not ok and "8 天" in message


def test_strict_report_distinguishes_daily_windows_and_failures(capsys, monkeypatch):
    from agrilaw.cli import report_sync
    monkeypatch.setenv("GITHUB_ACTIONS", "true")
    good = dict(source_id="rmis-interpretations", status="ok", failed=0, rejected=0, complete=False, errors=[])
    assert report_sync({"sources": [good]}) == 0
    for state in ("partial", "quarantined", "unavailable"):
        assert report_sync({"sources": [good, dict(good, status=state, errors=["空白頁\n未完成"])]}) == 1
        assert "::error::rmis-interpretations " + state in capsys.readouterr().err
    assert report_sync({"sources": [dict(good, rejected=1)]}) == 1
    assert report_sync({"sources": [good], "postprocess": {"error": "broken"}}) == 1


def test_redirect_requires_live_law_copy_and_matching_text(data_dir):
    import re
    from agrilaw.store import Store
    from agrilaw import paths
    from agrilaw.sync import Run
    from agrilaw.util import subject_key

    no, title = "農輔字第0920050505號", "共有農地之農舍面積認定"
    url = BASE + "LawExp.aspx?id=2006"
    sk = f"rmis-lawexp:{no}|{subject_key(title)}"
    old = {"id": "itp-verified", "docno": no, "date": None, "subject": title, "content": "官方原文",
           "sources": [{"source_id": "rmis-lawexp", "source_key": sk, "url": url}]}
    Store(paths.INTERP).put(old)
    listing = f"""<html><a id="lvList_hlkEdit_0" href="NewsDetail.aspx?id=52">{title}</a>
    <span id="lvList_lblExpDate_0">92/05/07</span><span id="lvList_lblExpWord_0">{no}</span></html>"""
    law = f"""<html><span id="ucLawExpOut1_lblLawName">農舍辦法</span>
    <span id="dl4_lbl_exp_wprd_0">{no}</span><span id="dl4_lbl_exp_title_0">{title}</span>
    <span id="dl4_lbl_exp_content_0">官方原文</span></html>"""

    class Redirect(FakeClient):
        def get(self, url, **kw):
            result = super().get(url, **kw)
            if "NewsDetail" in url:
                result.url = BASE + "NewsList.aspx"
            return result

    for alt in (law.replace("官方原文", "不同內容"), law.replace(title, "其他主旨"), law):
        client = Redirect({re.escape(url): alt, BASE + "News.*": listing})
        job = Run("weekly", client=client)
        job.index[sk] = {"id": old["id"]}
        job.run_source("rmis-interpretations")
        report = job.log["sources"][0]
        if alt == law:
            assert report["status"] == "ok" and report["modified"] == 1
            assert job.interps.get(old["id"])["date"] == "2003-05-07"
            assert job.index["rmis:52"] == {"id": old["id"], "list_hash": None}
        else:
            assert report["status"] == "partial" and report["failed"] == 1
            assert job.interps.get(old["id"]) == old


def test_failed_historical_detail_retried_despite_unchanged_list(data_dir, monkeypatch):
    from agrilaw.sync import Run
    from agrilaw.collectors import rmis
    sid = "rmis-interpretations"
    def pages(url):
        page = int(url.split("=")[-1]) if "=" in url else 1
        if page == 8:
            return '<html><a id="lvList_hlkEdit_0" href="NewsDetail.aspx?id=6075">農地</a></html>'
        return page_html(page, 8)

    client = FakeClient()
    client.routes = {BASE + r"NewsList.aspx.*": pages, **client.routes}
    Run("weekly", client=client, only=[sid]).execute()
    client.down.add("NewsDetail")
    failed = Run("monthly", client=client, only=[sid])
    failed.execute()
    assert failed.status[sid]["detail_retry"] == {"rmis:6075": 8}
    monkeypatch.setattr(rmis, "archive_window", lambda *a: range(4, 5))
    client.down.clear()
    client.calls.clear()
    daily = Run("daily", client=client, only=[sid])
    daily.execute()
    assert BASE + "NewsList.aspx?page=8" in client.calls
    assert client.calls.count(BASE + "NewsDetail.aspx?id=6075") == 1
    assert "detail_retry" not in daily.status[sid]
    client.calls.clear()
    Run("daily", client=client, only=[sid]).execute()
    assert BASE + "NewsList.aspx?page=8" not in client.calls


def test_detail_budget_counts_failed_requests_and_queues_rest(data_dir):
    client = FakeClient(down=["NewsDetail"])
    res = RmisInterpretations({"max_detail_per_run": 2}, client).collect("weekly")
    assert sum("NewsDetail" in url for url in client.calls) == 2
    assert len(res.extra["detail_retry"]) > 2 and not res.complete
    assert sum("上限" in e for e in res.errors) == 1
