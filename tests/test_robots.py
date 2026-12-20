from unittest.mock import Mock

import pytest

from agrilaw.collectors import audit
from agrilaw.collectors.rmis import BASE, RmisInterpretations, RmisLaws
from agrilaw.http import Client


@pytest.mark.parametrize("code, status, expected_calls", [
    (401, "robots_disallowed", 1),
    (403, "robots_disallowed", 1),
    (429, "unavailable", 3),
    (503, "unavailable", 3),
    (200, "robots_disallowed", 1),
])
def test_rmis_and_audit_share_policy(monkeypatch, code, status, expected_calls):
    monkeypatch.setattr("agrilaw.http.time.sleep", lambda _: None)
    monkeypatch.setattr(audit, "load_yaml", lambda _: {
        "sources": [{"id": "rmis-laws", "url": BASE + "Directory.aspx"}]
    })
    session = Mock()
    session.get.return_value = Mock(status_code=code, text="User-agent: *\nDisallow: /Web/")
    client = Client(session=session)
    entry = audit.SourceAudit({}, client).collect("monthly").records[0]
    assert entry["reachable"] is None
    assert entry["robots_allowed"] is (None if status == "unavailable" else False)
    for collector in (RmisLaws, RmisInterpretations):
        result = collector({}, client).collect("daily")
        assert result.status == status
        assert not result.complete and not result.records
        assert ("robots.txt rule" if code == 200 else f"HTTP {code}") in result.errors[0]
    assert session.get.call_count == expected_calls
    assert all(call.args[0].endswith("/robots.txt") for call in session.get.call_args_list)


def test_transient_error_then_missing_policy(monkeypatch):
    monkeypatch.setattr("agrilaw.http.time.sleep", lambda _: None)
    session = Mock()
    session.get.side_effect = [Mock(status_code=503), Mock(status_code=404)]
    client = Client(session=session)
    assert client.robots_allowed(BASE + "Directory.aspx")
    assert client.robots_allowed(BASE + "NewsList.aspx")
    assert session.get.call_count == 2
