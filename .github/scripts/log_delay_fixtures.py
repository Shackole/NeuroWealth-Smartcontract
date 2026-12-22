"""Offline fixtures for the Loki ingestion check."""
from unittest.mock import patch
import log_delay

old = [{"values": [["1", "nw-probe-earlier"]]}]


def scenario(outcome):
    clock = [0]
    values = []

    def fake_request(path, remaining, body=None):
        if body:
            values.extend(body["streams"][0]["values"])
            return
        assert values[0][1] in path
        if outcome == "offline":
            raise ConnectionError
        if outcome == "visible" and clock[0] >= 5:
            return [{"values": values}]
        return old

    with patch.object(log_delay, "request", fake_request), \
         patch("time.monotonic", lambda: clock[0]), \
         patch("time.sleep", lambda delay: clock.__setitem__(0, clock[0] + delay)):
        return log_delay.measure(limit=7)


assert scenario("visible") == (0, "Marker searchable after 5.00s")
assert scenario("stale") == (1, "Ingestion timeout after 7s")
assert scenario("offline") == (2, "Transport or Loki API failure")
