"""Exercise the real API + queue + receiver through the Next.js BFF.

Usage: python scripts/smoke_test.py http://127.0.0.1:3000
No credentials or signing secrets are printed.
"""

import http.cookiejar
import json
import sys
import time
import urllib.error
import urllib.request
import uuid

BASE = sys.argv[1].rstrip("/") if len(sys.argv) > 1 else "http://localhost:3000"
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))


def request(path, data=None, method=None):
    body = json.dumps(data).encode() if data is not None else None
    req = urllib.request.Request(
        f"{BASE}/api/{path}",
        data=body,
        method=method,
        headers={"Content-Type": "application/json", "Origin": BASE},
    )
    with opener.open(req, timeout=15) as response:
        return json.load(response)


def wait_for(event_id, expected="delivered", timeout=55):
    started = time.monotonic()
    while time.monotonic() - started < timeout:
        event = request(f"events/{event_id}")
        if event["status"] == expected:
            return event
        if event["status"] == "failed" and expected != "failed":
            raise AssertionError(f"Unexpected failure: {event['attempts']}")
        time.sleep(0.7)
    raise AssertionError(
        f"Delivery did not reach {expected} within {timeout}s. Check worker and beat."
    )


request("session", {})
workspace = request("workspace")
project = workspace["projects"][0]
event = wait_for(workspace["events"][0]["id"])
assert [a["status_code"] for a in event["attempts"]] == [503, 503, 200], event
assert event["receipt"]["effect_count"] == 1
assert all(a["signature_valid"] for a in event["attempts"])
print("PASS real HTTP: 503 -> 503 -> 200; HMAC verified; one receiver effect")
request(f"events/{event['id']}/replay", {})
replayed = wait_for(event["id"])
assert replayed["attempt_count"] == 4
assert json.loads(replayed["attempts"][-1]["response_body"])["duplicate"] is True
assert replayed["receipt"]["effect_count"] == 1
print("PASS replay: same event ID, preserved attempt history, duplicate suppressed")
request(f"endpoints/{project['endpoint']['id']}", {"mode": "reject"}, "PATCH")
created = request(
    "events",
    {
        "project_id": project["id"],
        "event_type": "order.created",
        "payload": {"order_id": "smoke"},
        "idempotency_key": uuid.uuid4().hex,
    },
)
failed = wait_for(created["event"]["id"], "failed")
assert failed["attempt_count"] == 1 and failed["attempts"][0]["status_code"] == 400
print("PASS permanent 400: failed once, no retry")
request(f"endpoints/{project['endpoint']['id']}", {"mode": "success"}, "PATCH")
print("Smoke test complete.")
