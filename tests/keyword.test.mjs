import test from "node:test";
import assert from "node:assert/strict";
import { matches } from "../src/keyword.ts";

test("severity, IPv4 and MAC tokens, case insensitive and bounded", () => {
  const text = "⚙ error WARN ok Info DEBUG 10.10.2.1 02:aa:bb:cc:dd:ee";
  const hits = matches(text);
  assert.deepEqual(hits.map(h => h.kind), [0,1,2,3,4,5,5]);
  assert.deepEqual(hits.map(h => text.slice(h.start,h.start+h.length)),text.split(" ").slice(1));
  assert.deepEqual(matches("debugger disconnected 256.0.1.1 okapi"), []);
});
test("multiword error phrases and shell status", () => {
  assert.deepEqual(matches("Permission denied / Connection refused / SUCCESS").map(h=>h.kind),[0,0,2]);
});
