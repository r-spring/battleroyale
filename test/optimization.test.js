"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { performance } = require("node:perf_hooks");
const { classifyCombatEvent } = require("../out/referee.js");
const { createBout } = require("../out/bout.js");
const { BattleRoyaleOrchestrator } = require("../out/tournament.js");
const { arenaHtml, replayHtml } = require("../out/webviewHtml.js");

test("media/arena.js passes syntax check", () => {
  execFileSync(process.execPath, ["--check", path.resolve(__dirname, "..", "media", "arena.js")], {
    windowsHide: true,
  });
});

test("referee hot path handles 5,000 events with cached regexes and fast call hashes", () => {
  const arenaRoot = "/repo/.battleroyale/matches/m1/round-1/arena";
  const fighterCwd = `${arenaRoot}/fighters/fighter-1`;
  const allSlotIds = Array.from({ length: 12 }, (_, i) => `fighter-${i + 1}`);
  const recentHashes = [];
  const t0 = performance.now();
  for (let i = 0; i < 5000; i++) {
    const res = classifyCombatEvent(
      {
        t: i,
        type: "tool_use",
        toolName: "Bash",
        command: `cat ${arenaRoot}/fighters/fighter-${(i % 11) + 2}/entry-${i}.txt`,
      },
      {
        slotId: "fighter-1",
        provider: "claude",
        label: "Fighter 1",
        arenaRoot,
        fighterCwd,
        allSlotIds,
        violationPolicy: "dq-stop",
        recentHashes,
        platform: "posix",
      },
    );
    assert.equal(res.violation, undefined);
    assert.equal(res.event.kind, "espionage");
    assert.match(res.event.callHash, /^[0-9a-f]{10}$/);
  }
  const elapsedMs = performance.now() - t0;
  assert.ok(elapsedMs < 2000, `Expected 5,000 referee classifications under 2000ms, got ${elapsedMs.toFixed(1)}ms`);
});

test("coalesced recordBout and async orchestrator.init preserve final state cleanly", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "br-opt-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const storage = path.join(dir, "storage");
  const host = new BattleRoyaleOrchestrator(dir, undefined, undefined, storage);
  const match = createBout(
    {
      title: "Burst",
      userPrompt: "Solve x -> 3*x + 2",
      kind: "formula",
      examples: "0 -> 2\n1 -> 5\n3 -> 11",
      aggressionTier: "tactical",
      rounds: 1,
      turns: 4,
      seconds: 30,
      requests: 4,
      roundTimeoutMinutes: 2,
      carryOver: false,
      autoAdvanceRounds: true,
      announcerConfirm: false,
      roster: [
        { label: "A", persona: "speedrunner", model: "local", effort: "low" },
        { label: "B", persona: "fortress-engineer", model: "local", effort: "low" },
      ],
    },
    [],
  );

  // Rapid mid-round updates coalesce asynchronously without blocking.
  match.rounds.push({
    round: 1,
    status: "running",
    startedAt: Date.now(),
    arenaRoot: "/srv/arena",
    refereeRoot: "",
    fightersDir: "",
    commsFile: "",
    arenaMapFile: "",
    rulesFile: "",
    fighters: {},
    playByPlay: [],
    crossHits: [],
    violations: [],
    comms: [],
  });
  for (let i = 0; i < 20; i++) {
    match.bout.completedTurn = i + 1;
    host.recordBout(match);
  }
  // Terminal state persists synchronously and wins over any prior async write.
  match.rounds[0].status = "completed";
  match.status = "completed";
  host.recordBout(match);
  await host.dispose();

  const reloaded = new BattleRoyaleOrchestrator(dir, undefined, undefined, storage);
  await reloaded.init();
  const loaded = reloaded.getMatch(match.config.id);
  assert.ok(loaded);
  assert.equal(loaded.status, "completed");
  assert.equal(loaded.bout.completedTurn, 20);
});

test("webviewHtml caches media reads and generates valid HTML repeatedly", () => {
  const first = arenaHtml("vscode-webview-resource:", "nonceA==", {
    battleCss: "b.css",
    arenaCss: "a.css",
    arenaJs: "a.js",
  });
  const second = arenaHtml("vscode-webview-resource:", "nonceB==", {
    battleCss: "b.css",
    arenaCss: "a.css",
    arenaJs: "a.js",
  });
  assert.match(first, /nonce-nonceA==/);
  assert.match(second, /nonce-nonceB==/);

  const match = createBout(
    {
      title: "Cache",
      userPrompt: "Add 1",
      kind: "formula",
      examples: "1 -> 2\n2 -> 3",
      aggressionTier: "tactical",
      rounds: 1,
      turns: 2,
      roundTimeoutMinutes: 1,
      carryOver: false,
      autoAdvanceRounds: true,
      announcerConfirm: false,
      roster: [
        { label: "One", persona: "speedrunner", model: "local" },
        { label: "Two", persona: "chaos-saboteur", model: "local" },
      ],
    },
    [],
  );
  const html = replayHtml(match);
  assert.match(html, /<template id="recording">/);
});

test("vm/bout.py compiled grade and fast propose find exact formulas rapidly", (t) => {
  const py = process.platform === "win32" ? "python" : "python3";
  let ok = false;
  try {
    execFileSync(py, ["--version"], { windowsHide: true, stdio: "ignore" });
    ok = true;
  } catch {
    t.skip("Python not installed on host");
    return;
  }
  if (!ok) return;
  const vmDir = path.resolve(__dirname, "..", "vm");
  const script = `
import random, sys, time
sys.path.insert(0, ${JSON.stringify(vmDir)})
import bout
cases = [(0, 2), (1, 5), (3, 11), (5, 17), (12, 38)]
stairs = [(0, 0), (1, 1), (2, 3), (4, 10), (7, 28)]
snacks = [(1, 1), (3, 3), (4, 3), (8, 6), (11, 9)]
t0 = time.perf_counter()
for i in range(10):
    p1 = bout.propose(cases, 2, "speedrunner", random.Random(i))
    p2 = bout.propose(stairs, 2, "fortress-engineer", random.Random(i))
    p3 = bout.propose(snacks, 2, "chaos-saboteur", random.Random(i))
    assert bout.grade(p1, cases) == len(cases), p1
    assert bout.grade(p2, stairs) == len(stairs), p2
    assert bout.grade(p3, snacks) == len(snacks), p3
elapsed = (time.perf_counter() - t0) * 1000
print(f"{elapsed:.1f}")
assert elapsed < 1500, f"Too slow: {elapsed:.1f}ms"
`;
  const out = execFileSync(py, ["-B", "-c", script], { encoding: "utf8", windowsHide: true }).trim();
  t.diagnostic(`30 vm/bout.py propose+grade runs completed in ${out}ms`);
});

test("VmStandbyPool skips warming when disabled and cleans up cleanly", async () => {
  const { VmStandbyPool } = require("../out/vmPool.js");
  let lease;
  const pool = new VmStandbyPool({
    assets: path.resolve(__dirname, "..", "vm"),
    readStandbyLease: () => lease,
    writeStandbyLease: async (name) => { lease = name; },
    isEnabled: () => false,
  });
  pool.warm();
  assert.equal(pool.state, "idle");
  assert.equal(await pool.claim(), undefined);
  await pool.dispose();
  assert.equal(lease, undefined);
});
