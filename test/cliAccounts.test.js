"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { ModelGateway } = require("../out/modelGateway.js");
const { isProvider, turnCommand, readReply } = require("../out/cliBridge.js");

test("CLI fighters send prompt data outside argv and consume only the final reply", () => {
  const prompt = 'Match data · "one"\nsecond line';
  const answer = JSON.stringify({ script: "echo 42" });
  const replies = {
    claude: [{ type: "system" }, { type: "result", is_error: false, result: answer }],
    codex: { type: "item.completed", item: { type: "agent_message", text: answer } },
    grok: { result: answer },
    antigravity: { event: "result", result: { status: "SUCCESS", response: answer } },
  };
  for (const [provider, reply] of Object.entries(replies)) {
    assert.equal(isProvider(provider), true);
    const { args, input } = turnCommand(provider, "chosen-model", "high", prompt, "arena");
    assert.equal(args[args.indexOf("--model") + 1], "chosen-model");
    assert.doesNotMatch(args.join(" "), /Match data|dangerously|bypassPermissions/);
    if (provider === "antigravity") assert.equal(JSON.parse(input).message.content, prompt);
    else if (provider === "grok") assert.ok(args.includes("--prompt-file"));
    else assert.equal(input, prompt);
    assert.equal(readReply(provider, JSON.stringify(reply)), answer);
  }
  assert.equal(isProvider("openai"), false);
  assert.equal(isProvider("vscode"), false);
  assert.equal(isProvider("gemini"), false);
});

// Opt in only on a workstation with all four CLI accounts. No prompts or sign-ins.
test("find current CLI accounts and publish only their listed models", {
  skip: process.env.BATTLE_ROYALE_CLI_CHECK !== "1",
}, async t => {
  const gateway = new ModelGateway(["claude", "codex", "grok", "antigravity"]);
  try {
    const defaults = gateway.accounts.filter(a => a.id === a.provider);
    await Promise.all(gateway.accounts.map(a => gateway.refresh(a.id, () => {})));
    const models = gateway.catalog();
    for (const account of gateway.accounts) {
      t.diagnostic([account.provider, account.id === account.provider ? "default" : "profile", account.state,
        account.detail, account.identity ? "identity reported" : "no identity", (account.quotas?.length ?? 0) + " quota windows"].join(" · "));
      if (account.state === "ready") assert.ok(models.some(m => m.accountId === account.id));
    }
    assert.equal(new Set(models.map(m => m.id)).size, models.length);
    for (const account of defaults) {
      assert.equal(account.state, "ready", account.name);
      assert.ok(models.some(m => m.provider === account.provider && m.id.startsWith("cli:" + account.provider + ":")));
    }
  } finally {
    gateway.dispose();
  }
});

test("workspace accounts are opt-in, unique and removable without signing out", () => {
  const gateway = new ModelGateway();
  assert.deepEqual(gateway.accounts, []);
  gateway.add("codex");
  gateway.add("codex");
  assert.deepEqual(gateway.accounts.map(a => a.id), ["codex"]);
  assert.ok(!gateway.available().some(a => a.id === "codex"));
  const restored = new ModelGateway(gateway.accounts.map(a => a.id));
  assert.deepEqual(restored.accounts.map(a => a.id), ["codex"]);
  restored.remove("codex");
  assert.deepEqual(restored.accounts, []);
  assert.ok(restored.available().some(a => a.id === "codex"));
  restored.add("codex");
  assert.equal(restored.accounts[0].state, "unchecked");
});
