import { test } from "node:test";
import assert from "node:assert/strict";
import { networkFailure, retryDelay } from "../src/recovery.ts";

test("only network failures trigger recovery", () => {
  for (const reason of ["connection lost", "Broken pipe (os error 32)", "Connection reset by peer (os error 54)", "connection timed out"]) {
    assert.equal(networkFailure(reason), true);
  }
  for (const reason of [null, "exit status 0", "exit status 1", "authentication failed", "HOST KEY CHANGED", "password needed", "host key was not accepted"]) {
    assert.equal(networkFailure(reason), false);
  }
});
test("bounded retries pause offline or when hidden", () => {
  assert.deepEqual([0,1,2,3,4,5].map(n => retryDelay(n,true,true)),[1500,3000,6000,12000,24000,null]);
  assert.equal(retryDelay(0,false,true),null);
  assert.equal(retryDelay(0,true,false),null);
  assert.equal(retryDelay(Infinity,true,true),null);
});
