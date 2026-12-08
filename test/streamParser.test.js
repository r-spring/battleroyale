"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { parseStreamLine } = require("../out/streamParser.js");

test("parseStreamLine normalizes Claude, Codex, Grok, Antigravity, Gemini, and plain text lines", () => {
  const claudeLine = JSON.stringify({
    type: "assistant",
    message: {
      content: [
        { type: "tool_use", id: "c1", name: "Edit", input: { file_path: "src/app.js", new_string: "a\nb", old_string: "a" } },
      ],
    },
  });
  const claudeEvs = parseStreamLine("claude", claudeLine, 100);
  assert.equal(claudeEvs.length, 1);
  assert.equal(claudeEvs[0].type, "tool_use");
  assert.equal(claudeEvs[0].filePath, "src/app.js");
  assert.deepEqual(claudeEvs[0].size, { add: 2, del: 1 });

  const codexCmdLine = JSON.stringify({
    type: "item.started",
    item: { id: "cmd1", type: "command_execution", command: "npm test" },
  });
  const codexEvs = parseStreamLine("codex", codexCmdLine, 200);
  assert.equal(codexEvs[0].toolName, "Bash");
  assert.equal(codexEvs[0].command, "npm test");

  const codexChangeLine = JSON.stringify({
    type: "item.completed",
    item: { id: "fc1", type: "file_change", changes: [{ path: "rival/index.js", kind: "modify" }] },
  });
  assert.equal(parseStreamLine("codex", codexChangeLine, 201)[0].filePath, "rival/index.js");

  const geminiLine = JSON.stringify({
    type: "tool_use",
    tool_name: "run_shell_command",
    tool_id: "g1",
    parameters: { command: "git commit -m 'checkpoint'" },
  });
  const geminiEvs = parseStreamLine("gemini", geminiLine, 300);
  assert.equal(geminiEvs[0].command, "git commit -m 'checkpoint'");

  const agyLine = JSON.stringify({
    event: "tool_use",
    name: "Edit",
    input: { TargetFile: "../grok-1/test.js" },
  });
  assert.equal(parseStreamLine("antigravity", agyLine, 400)[0].filePath, "../grok-1/test.js");

  const plain = parseStreamLine("custom", "Sabotaged rival successfully", 500);
  assert.equal(plain[0].type, "assistant_text");
  assert.equal(plain[0].text, "Sabotaged rival successfully");
});
