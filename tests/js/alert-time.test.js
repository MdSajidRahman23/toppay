const test = require("node:test");
const assert = require("node:assert");
const A = require("../../public/ext/lib/alert-time.js");

test("portal timestamp parser accepts ISO and numeric epoch timestamps", () => {
  assert.equal(A.parsePortalTimestamp("2026-12-21T10:30:00+06:00"), Date.parse("2026-12-21T04:30:00Z"));
  assert.equal(A.parsePortalTimestamp("2026-12-21T10:30:00+0600"), Date.parse("2026-12-21T04:30:00Z"));
  assert.equal(A.parsePortalTimestamp("2026-12-21T04:30:00Z"), Date.parse("2026-12-21T04:30:00Z"));
  assert.equal(A.parsePortalTimestamp("2026-12-21T10:30:00-05:30"), Date.parse("2026-12-21T16:00:00Z"));
  const ms = Date.parse("2026-12-21T04:30:00Z");
  assert.equal(A.parsePortalTimestamp(String(ms)), ms);
  assert.equal(A.parsePortalTimestamp(String(Math.floor(ms / 1000))), ms);
});

test("portal timestamp parser accepts supported locale date/time formats", () => {
  const expected = new Date(2026, 11, 21, 13, 30, 0).getTime();
  assert.equal(A.parsePortalTimestamp("21/12/2026 1:30 PM"), expected);
  assert.equal(A.parsePortalTimestamp("21-Dec-2026 1:30 PM"), expected);
  assert.equal(A.parsePortalTimestamp("Dec 21, 2026 1:30 PM"), expected);
  assert.equal(A.parsePortalTimestamp("২১/১২/২০২৬ ১:৩০ PM"), expected);
});

test("date-only, invalid and implausible timestamps are not treated as portal creation times", () => {
  assert.equal(A.parsePortalTimestamp("2026-12-21"), null);
  assert.equal(A.parsePortalTimestamp("31/02/2026 10:00"), null);
  assert.equal(A.parsePortalTimestamp("not a date"), null);
  assert.equal(A.parsePortalTimestamp("100"), null);
});

test("card timestamp uses explicit portal-created timestamp attributes", () => {
  const card = {
    getAttribute: (name) => name === "data-created-at" ? "2026-12-21T10:30:00+06:00" : null,
    querySelectorAll: () => [],
    textContent: "ID: 12345",
  };
  assert.equal(A.cardTimestamp(card), Date.parse("2026-12-21T04:30:00Z"));
});

test("stale threshold is exactly eight minutes and rejects future or implausibly old timestamps", () => {
  const now = Date.UTC(2026, 11, 21, 12, 0, 0);
  assert.equal(A.isStaleTimestamp(now - 8 * 60 * 1000, now, 8 * 60 * 1000, 90 * 24 * 60 * 60 * 1000), true);
  assert.equal(A.isStaleTimestamp(now - (8 * 60 * 1000 - 1), now, 8 * 60 * 1000, 90 * 24 * 60 * 60 * 1000), false);
  assert.equal(A.isStaleTimestamp(now + 1000, now, 8 * 60 * 1000, 90 * 24 * 60 * 60 * 1000), false);
  assert.equal(A.isStaleTimestamp(now - 91 * 24 * 60 * 60 * 1000, now, 8 * 60 * 1000, 90 * 24 * 60 * 60 * 1000), false);
});

test("card timestamp ignores generic date classes to avoid confusing birth dates with application time", () => {
  const dateNode = { getAttribute: () => null, textContent: "12/01/1990", querySelectorAll: () => [] };
  const card = {
    textContent: "Customer Date of Birth: 12/01/1990",
    querySelectorAll: (selector) => selector.includes("class*=date") ? [dateNode] : [],
    getAttribute: () => null,
  };
  assert.equal(A.cardTimestamp(card), null);
});
