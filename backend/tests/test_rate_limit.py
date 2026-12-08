import pytest
from starlette.requests import Request

from app.core.rate_limit import FailureGuard, TooManyAttemptsError, client_ip, raise_if_locked


def _req(headers: dict, host: str = "10.0.0.1") -> Request:
    return Request({
        "type": "http", "method": "POST", "path": "/",
        "headers": [(k.lower().encode(), v.encode()) for k, v in headers.items()],
        "client": (host, 1234),
    })


def test_client_ip_prefers_edge_headers():
    assert client_ip(_req({"CF-Connecting-IP": "1.2.3.4", "X-Forwarded-For": "9.9.9.9"})) == "1.2.3.4"
    assert client_ip(_req({"X-Forwarded-For": "5.6.7.8, 10.0.0.2"})) == "5.6.7.8"
    assert client_ip(_req({})) == "10.0.0.1"


def test_guard_blocks_after_max_failures_and_resets():
    g = FailureGuard(max_failures=3, window_seconds=60)
    for _ in range(2):
        g.fail("a@x.com")
    assert g.retry_after("a@x.com") == 0
    g.fail("a@x.com")
    assert g.retry_after("a@x.com") > 0
    assert g.retry_after("otra@x.com") == 0
    g.reset("a@x.com")
    assert g.retry_after("a@x.com") == 0


def test_guard_window_expires(monkeypatch):
    import app.core.rate_limit as rl
    t = [1000.0]
    monkeypatch.setattr(rl.time, "monotonic", lambda: t[0])
    g = FailureGuard(max_failures=2, window_seconds=60)
    g.fail("k"); g.fail("k")
    assert g.retry_after("k") > 0
    t[0] += 61
    assert g.retry_after("k") == 0


def test_raise_if_locked_message():
    g = FailureGuard(max_failures=1, window_seconds=600)
    g.fail("k")
    with pytest.raises(TooManyAttemptsError) as e:
        raise_if_locked((g, "k"))
    assert e.value.status_code == 429
    assert "10 minuto" in e.value.detail["message"]
