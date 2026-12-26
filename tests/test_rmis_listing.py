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
