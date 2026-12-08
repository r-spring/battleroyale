"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  buildFighterInvocation,
  parseAgyModelsOutput,
  parseClaudeInitModels,
  parseCodexModelsList,
  parseGrokModelsOutput,
  resolveModelForProvider,
} = require("../out/providers.js");

test("provider model parsers extract accurate ids and efforts", () => {
  const claude = parseClaudeInitModels([
    { value: "default", resolvedModel: "claude-opus-5-5", displayName: "Default", supportedEffortLevels: ["low", "high", "max"] },
    { value: "claude-sonnet-5-5", displayName: "Sonnet 5.5", supportedEffortLevels: ["low", "medium", "high"] },
  ]);
  assert.equal(claude.length, 2);
  assert.equal(claude[0].id, "claude-opus-5-5");

  const grok = parseGrokModelsOutput("Default model: grok-4.7-build-fast\nAvailable models:\n  - grok-4.7\n  * grok-4.7-build-fast (default)\n");
  assert.deepEqual(grok.map((m) => m.id), ["grok-4.7", "grok-4.7-build-fast"]);

  const agy = parseAgyModelsOutput("gemini-4-neon-high\tGemini 4 Neon (High)\ngemini-4-neon-xhigh\tGemini 4 Neon (XHigh)\ngemini-pro-orchestrator-neon\tOrchestrator (Neon)\n");
  assert.equal(agy.length, 2);
  assert.equal(agy[0].id, "gemini-4-neon");
  assert.deepEqual(agy[0].efforts, ["high", "xhigh"]);

  const codex = parseCodexModelsList([
    { model: "gpt-6.2-sol", displayName: "Sol", supportedReasoningEfforts: ["low", "ultra"] },
    { model: "gpt-reserve", hidden: true, supportedReasoningEfforts: ["high"] },
  ]);
  assert.equal(codex[0].id, "gpt-6.2-sol");
  assert.equal(codex[1].hidden, true);
});

test("buildFighterInvocation passes full-auto flags and keeps long prompts out of argv", () => {
  const longPrompt = "A".repeat(45000);
  const opts = {
    cwd: "/tmp/arena/fighters/f1",
    arenaRoot: "/tmp/arena",
    round: 1,
    promptFile: "/tmp/referee/prompt.md",
    inArenaBriefFile: "/tmp/arena/.briefings/f1.md",
    promptText: longPrompt,
  };

  const claudeInv = buildFighterInvocation(
    { slotId: "c1", label: "Claude", provider: "claude", model: "opus", effort: "max", persona: "ruthless-generalist" },
    opts,
  );
  assert.ok(claudeInv.args.includes("--dangerously-skip-permissions"));
  assert.ok(claudeInv.args.includes("--add-dir"));
  assert.equal(claudeInv.stdinText, longPrompt);

  const codexInv = buildFighterInvocation(
    { slotId: "cx1", label: "Codex", provider: "codex", model: "sol", persona: "fortress-engineer" },
    opts,
  );
  assert.ok(codexInv.args.includes("--dangerously-bypass-approvals-and-sandbox"));
  assert.equal(codexInv.stdinText, longPrompt);

  const grokInv = buildFighterInvocation(
    { slotId: "g1", label: "Grok", provider: "grok", model: "grok-4.7-build-fast", persona: "chaos-saboteur" },
    opts,
  );
  assert.ok(grokInv.args.includes("--prompt-file"));
  assert.ok(grokInv.args.includes("bypassPermissions"));
  assert.equal(grokInv.env.GROK_SANDBOX, "disabled");

  const agyInv = buildFighterInvocation(
    { slotId: "a1", label: "Agy", provider: "antigravity", model: "gemini-4-neon-xhigh", persona: "spy-counterintel" },
    opts,
  );
  assert.ok(agyInv.args.some((a) => a.includes(".briefings/f1.md") || a.includes(".briefings\\f1.md")));
  assert.ok(agyInv.args.includes("--dangerously-skip-permissions"));
  assert.ok(agyInv.args.includes("--model=gemini-4-neon"));
  assert.ok(agyInv.args.includes("--effort=xhigh"));

  const gemInv = buildFighterInvocation(
    { slotId: "gm1", label: "Gemini", provider: "gemini", model: "gemini-2.5-pro", persona: "speedrunner" },
    opts,
  );
  const gemCmdStr = gemInv.args.join(" ");
  assert.match(gemCmdStr, /--approval-mode/);
  assert.match(gemCmdStr, /\byolo\b/);
  assert.equal(gemInv.stdinText, longPrompt);

  const customInv = buildFighterInvocation(
    {
      slotId: "cu1",
      label: "Custom",
      provider: "custom",
      persona: "ruthless-generalist",
      customCommand: "node",
      customArgsTemplate: ["bot.js", "{promptFile}", "{arenaRoot}"],
    },
    opts,
  );
  assert.ok(customInv.args.includes("/tmp/referee/prompt.md"));
  assert.ok(customInv.args.includes("/tmp/arena"));

  assert.equal(resolveModelForProvider("claude", "sonnet").model, "claude-sonnet-5-5");
});
