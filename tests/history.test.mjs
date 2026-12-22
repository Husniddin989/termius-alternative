import test from "node:test";
import assert from "node:assert/strict";
import { loadHistory, rememberCommand, removeCommand, visibleCommand } from "../src/history.ts";

const data = new Map();
globalThis.localStorage = {
  getItem: key => data.get(key),
  setItem: (key, value) => data.set(key, value),
  removeItem: key => data.delete(key),
};

test("only visibly echoed commands at a prompt enter history", () => {
  data.clear();
  data.set("commandHistory", JSON.stringify(["old unverified input"]));
  rememberCommand("hidden", "Password:");
  rememberCommand("hidden", "Password > hidden");
  rememberCommand("ls", "$  ls");
  rememberCommand("git status", "host:~$ git status");
  rememberCommand("whoami", "host:~# whoami");
  rememberCommand("git status", "mac % git status");
  assert.deepEqual(loadHistory(), ["whoami", "git status"]);
  removeCommand("whoami");
  assert.deepEqual(loadHistory(), ["git status"]);
  removeCommand();
  assert.equal(data.size, 0);
});

test("skip common inline credentials and control codes", () => {
  for (const line of ["export TOKEN=abc", "curl -u me:abc example.org", "cmd --password abc",
    "git clone https://me:pass@example.org", "x\ny", "echo \u202efoo", "docker login -pfoo"])
    assert.equal(visibleCommand(line), false);
  assert.equal(visibleCommand("docker ps -a"), true);
});

test("ignore corrupt storage and bound recent commands", () => {
  data.set("myterm.echoedCommands", "broken");
  assert.deepEqual(loadHistory(), []);
  data.set("myterm.echoedCommands", JSON.stringify(Array.from({length:500},(_,n)=>"ls "+n)));
  rememberCommand("pwd", "$ pwd");
  assert.equal(loadHistory().length, 500);
  assert.equal(loadHistory()[0], "ls 1");
  assert.equal(loadHistory().at(-1), "pwd");
});
