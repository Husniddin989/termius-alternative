import test from "node:test";
import assert from "node:assert/strict";
import { pauseForAccess } from "../src/syncAccess.ts";

test("cancelled Keychain access waits for a manual sync, network faults still retry", () => {
  for (const error of ["User canceled the operation", "operation cancelled", "Keychain read failed", "Missing sync credentials."]) {
    assert.ok(pauseForAccess(error));
  }
  for (const error of [null, undefined, "Network timeout", "GitHub returned 503"]) {
    assert.equal(pauseForAccess(error), false);
  }
});
