from tools import setup_public_repo as setup


def test_read_back_checks_effective_protection(monkeypatch):
    rules = []
    sources = {"": {"has_discussions": True, "description": "desc", "homepage": "home",
                    "topics": list(setup.TOPICS)},
               "/private-vulnerability-reporting": {"enabled": True},
               "/rules/branches/main": rules}
    monkeypatch.setattr(setup, "api", lambda path="": sources[path])
    assert not setup.verify()
    rules.append({"type": "deletion"})
    assert not setup.verify()
    rules.append({"type": "non_fast_forward"})
    assert setup.verify()
