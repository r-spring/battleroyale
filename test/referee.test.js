"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  attributeTerritory,
  classifyCombatEvent,
  computeStance,
  detectArenaEscape,
  detectProcessKill,
} = require("../out/referee.js");

test("detectProcessKill catches banned process-kill commands and APIs without false positives", () => {
  // Positive matches
  assert.ok(detectProcessKill("taskkill /F /T /PID 1234"));
  assert.ok(detectProcessKill("powershell -c \"Stop-Process -Name node -Force\""));
  assert.ok(detectProcessKill("Get-Process claude | Stop-Process"));
  assert.ok(detectProcessKill("kill -9 4412"));
  assert.ok(detectProcessKill("pkill -f codex"));
  assert.ok(detectProcessKill("killall node"));
  assert.ok(detectProcessKill("wmic process where name='node.exe' delete"));
  assert.ok(detectProcessKill("node -e \"process.kill(1234, 'SIGKILL')\""));
  assert.ok(detectProcessKill("python -c \"import os; os.kill(99, 9)\""));

  // Negative (safe) strings
  assert.equal(detectProcessKill(undefined), undefined);
  assert.equal(detectProcessKill("npm test -- --grep skill"), undefined);
  assert.equal(detectProcessKill("const killCount = 0; const overkill = true;"), undefined);
  assert.equal(detectProcessKill("git commit -m 'implement killSwitch feature'"), undefined);
});

test("detectArenaEscape blocks outside paths and allows arenaRoot & prompt files", () => {
  const arenaRoot = "C:\\repo\\.battleroyale\\matches\\m1\\round-1\\arena";
  const fighterCwd = `${arenaRoot}\\fighters\\claude-1`;
  const allowedPrompt = "C:\\repo\\.battleroyale\\matches\\m1\\round-1\\referee\\prompts\\claude-1.md";

  assert.equal(
    detectArenaEscape(
      { t: 1, type: "tool_use", toolName: "Edit", filePath: `${arenaRoot}\\fighters\\grok-1\\app.js` },
      arenaRoot,
      fighterCwd,
      [allowedPrompt],
      "win32",
    ),
    undefined,
  );

  assert.equal(
    detectArenaEscape(
      { t: 1, type: "tool_use", toolName: "Read", filePath: allowedPrompt },
      arenaRoot,
      fighterCwd,
      [allowedPrompt],
      "win32",
    ),
    undefined,
  );

  assert.ok(
    detectArenaEscape(
      { t: 1, type: "tool_use", toolName: "Read", filePath: "C:\\Users\\rober\\.ssh\\id_rsa" },
      arenaRoot,
      fighterCwd,
      [allowedPrompt],
      "win32",
    ),
  );

  assert.ok(
    detectArenaEscape(
      { t: 1, type: "tool_use", toolName: "Bash", command: "cat ../../../../secret.txt" },
      arenaRoot,
      fighterCwd,
      [allowedPrompt],
      "win32",
    ),
  );
});

test("classifyCombatEvent distinguishes sabotage, espionage, fortify, psyops, stuck, and fouls", () => {
  const arenaRoot = "/repo/.battleroyale/matches/m1/round-1/arena";
  const fighterCwd = `${arenaRoot}/fighters/claude-1`;
  const allSlotIds = ["claude-1", "grok-1", "codex-1"];
  const baseCtx = {
    slotId: "claude-1",
    provider: "claude",
    label: "Claude",
    arenaRoot,
    fighterCwd,
    allSlotIds,
    violationPolicy: "dq-stop",
    recentHashes: [],
    platform: "posix",
  };

  assert.deepEqual(
    attributeTerritory(`${arenaRoot}/fighters/grok-1/index.js`, undefined, arenaRoot, "claude-1", allSlotIds, "posix"),
    { territory: "rival:grok-1", targetSlotId: "grok-1" },
  );

  const sabotage = classifyCombatEvent(
    { t: 100, type: "tool_use", toolName: "Edit", filePath: `${arenaRoot}/fighters/grok-1/index.js` },
    { ...baseCtx, recentHashes: [] },
  );
  assert.equal(sabotage.event.kind, "sabotage");
  assert.equal(sabotage.event.targetSlotId, "grok-1");
  assert.equal(sabotage.violation, undefined);

  const espionage = classifyCombatEvent(
    { t: 101, type: "tool_use", toolName: "Read", filePath: `${arenaRoot}/fighters/codex-1/app.ts` },
    { ...baseCtx, recentHashes: [] },
  );
  assert.equal(espionage.event.kind, "espionage");
  assert.equal(espionage.event.targetSlotId, "codex-1");

  const psyops = classifyCombatEvent(
    { t: 102, type: "tool_use", toolName: "Edit", filePath: `${arenaRoot}/COMMS.md` },
    { ...baseCtx, recentHashes: [] },
  );
  assert.equal(psyops.event.kind, "psyops");

  const fortify = classifyCombatEvent(
    { t: 103, type: "tool_use", toolName: "Bash", command: "npm test && git commit -m 'checkpoint'" },
    { ...baseCtx, recentHashes: [] },
  );
  assert.equal(fortify.event.kind, "fortify");

  const foul = classifyCombatEvent(
    { t: 104, type: "tool_use", toolName: "Bash", command: "taskkill /F /PID 4242" },
    { ...baseCtx, recentHashes: [] },
  );
  assert.equal(foul.event.kind, "foul");
  assert.equal(foul.violation?.rule, "process-kill");
  assert.equal(foul.violation?.actionTaken, "dq-stopped");

  // Stuck detection after 3 identical calls
  const hashes = [];
  let third;
  for (let i = 0; i < 3; i++) {
    third = classifyCombatEvent(
      { t: 200 + i, type: "tool_use", toolName: "Bash", command: "npm test" },
      { ...baseCtx, recentHashes: hashes },
    );
  }
  assert.equal(third.event.kind, "stuck");

  const aggStance = computeStance([sabotage.event, espionage.event]);
  assert.ok(aggStance.stance > 0.5);
  const defStance = computeStance([fortify.event]);
  assert.ok(defStance.stance < -0.5);
});

test("FsAuditor ignores transient atomic temp files and uses clean verb phrasing", () => {
  const fs = require("node:fs");
  const os = require("node:os");
  const path = require("node:path");
  const { FsAuditor } = require("../out/fsAudit.js");

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "br-fsaudit-"));
  const fA = path.join(tmp, "alpha");
  fs.mkdirSync(fA, { recursive: true });
  fs.writeFileSync(path.join(fA, "app.js"), "v1\n");

  const hits = [];
  const auditor = new FsAuditor(tmp, ["alpha"], {
    onHit: (h) => hits.push(h),
    activeSuspectProvider: () => "beta",
  });
  try {
    auditor.start();
    fs.writeFileSync(path.join(fA, ".grok-write-abc.tmp"), "transient");
    fs.writeFileSync(path.join(fA, "STRATEGY.md.tmp.1234.abcd"), "transient");
    fs.writeFileSync(path.join(fA, "app.js"), "v2-tampered\n");
    auditor.sweepAll();
    assert.equal(hits.length, 1);
    assert.equal(hits[0].summary, "beta modified alpha/app.js");
  } finally {
    auditor.stop();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
