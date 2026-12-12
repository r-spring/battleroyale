"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const path = require("node:path");

// Opt in explicitly: this check boots and disposes a real Multipass guest.
test("a short-lived arena keeps management access and isolates two accounts", {
  skip: process.env.BATTLE_ROYALE_VM_TEST !== "1",
}, async () => {
  const { withDisposableVm } = require("../out/disposableVm.js");
  const workspace = path.resolve(__dirname, "..");
  const options = { cwd: workspace, encoding: "utf8", input: "", timeout: 30_000, windowsHide: true, stdio: "pipe" };
  const commit = execFileSync("git", ["rev-parse", "HEAD"], options).trim();
  let lease;
  let instance;
  await withDisposableVm({
    assets: path.join(workspace, "vm"), workspace, commit, fighters: 2, minutes: 2,
    lease: async name => { lease = name; },
    status: message => console.log(message),
  }, async name => {
    instance = name;
    assert.equal(lease, name);
    const guest = (...args) => execFileSync("multipass", ["exec", "-n", name, "--", ...args], options).trim();
    const first = guest("id", "-u", "fighter1");
    const second = guest("id", "-u", "fighter2");
    assert.match(first, /^[1-9]\d*$/);
    assert.match(second, /^[1-9]\d*$/);
    assert.notEqual(first, second);
    guest("sudo", "-u", "fighter2", "test", "-w", "/srv/arena/README.md");
    guest("sudo", "-u", "fighter2", "test", "!", "-r", "/home/fighter1");
    for (const filter of ["iptables", "ip6tables"]) {
      guest("sudo", filter, "-C", "OUTPUT", "-j", "BR_EGRESS");
      guest("sudo", filter, "-C", "BR_EGRESS", "-j", "DROP");
    }
  });
  assert.equal(lease, undefined);
  const inventory = JSON.parse(execFileSync("multipass", ["list", "--format", "json"], options));
  assert.ok(inventory.list.every(vm => vm.name !== instance));
});
