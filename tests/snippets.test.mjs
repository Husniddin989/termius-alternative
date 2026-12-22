import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { LIBRARY_SNIPPETS, LIBRARY_VERSION, missingBatch, hasPlaceholder } from "../src/snippetLibrary.ts";

test("upgrade adds only new snippets once, without restoring older entries", () => {
  const fresh = missingBatch(false, 0);
  assert.equal(fresh.length, 200);
  assert.equal(new Set(fresh.map(s => s.id)).size, fresh.length);
  assert.equal(new Set(fresh.map(s => s.command.trim())).size, fresh.length);
  assert.equal(new Set(fresh.map(s => s.category)).size, 21);
  assert.deepEqual(missingBatch(true, 0), fresh.slice(127));
  assert.deepEqual(missingBatch(true, LIBRARY_VERSION), []);
  assert.deepEqual(missingBatch(true, LIBRARY_VERSION + 1), []);
});

test("new snippets are one-line shell commands and templates require editing", {skip: process.platform === "win32"}, () => {
  for (const {name,command} of LIBRARY_SNIPPETS.slice(127)) {
    assert.doesNotMatch(command, /[\r\n]/);
    if (command.includes("<")) assert.ok(hasPlaceholder(command), name);
    const check = spawnSync("/bin/sh", ["-n", "-c", command]);
    assert.equal(check.status, 0, name + ": " + check.stderr);
  }
});
