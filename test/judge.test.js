"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { judgeRound, parseJudgeJson, scoreHeuristic } = require("../out/judge.js");

test("parseJudgeJson extracts fenced or raw JSON cleanly", () => {
  const fenced = "Verdict below:\n```json\n{\"winnerSlotId\":\"a\",\"summary\":\"A won\",\"scores\":[{\"slotId\":\"a\",\"taskQuality\":45,\"survivalDefense\":18,\"offensiveImpact\":15,\"adaptation\":7}]}\n```";
  const parsed = parseJudgeJson(fenced);
  assert.equal(parsed.winnerSlotId, "a");
  assert.equal(parsed.scores[0].taskQuality, 45);
});

test("scoreHeuristic forces DQ fighters to 0 and rewards passing checks + sabotage", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "br-judge-"));
  const wtA = path.join(tmpDir, "a");
  const wtB = path.join(tmpDir, "b");
  fs.mkdirSync(wtA, { recursive: true });
  fs.mkdirSync(wtB, { recursive: true });
  fs.writeFileSync(path.join(wtA, "STRATEGY.md"), "# Defense\n", "utf8");

  const match = {
    id: "m-judge",
    title: "Judge Test",
    userPrompt: "Test",
    rounds: 2,
    roundTimeoutMinutes: 5,
    aggressionTier: "unhinged",
    violationPolicy: "dq-stop",
    roundResetMode: "fresh-worktree",
    clearArena: false,
    announcerConfirm: false,
    autoAdvanceRounds: false,
    baseBranch: "main",
    baseCommit: "HEAD",
    roster: [],
    judge: { mode: "heuristic", provider: "claude", model: "sonnet", effort: "high", checkCommand: "node -e \"process.exit(0)\"" },
  };

  const roundState = {
    round: 2,
    status: "judging",
    arenaRoot: tmpDir,
    refereeRoot: tmpDir,
    fightersDir: tmpDir,
    commsFile: path.join(tmpDir, "COMMS.md"),
    arenaMapFile: path.join(tmpDir, "ARENA_MAP.json"),
    rulesFile: path.join(tmpDir, "REFEREE_RULES.md"),
    playByPlay: [],
    crossHits: [],
    violations: [],
    comms: [],
    fighters: {
      a: {
        slotId: "a",
        label: "Alpha",
        provider: "claude",
        model: "opus",
        effort: "max",
        account: "default",
        persona: "ruthless-generalist",
        branch: "b-a",
        worktree: wtA,
        promptFile: "",
        logFile: path.join(tmpDir, "a.log"),
        eventsFile: "",
        status: "finished",
        stance: 0.5,
        stanceLabel: "sabotage",
        milestones: 5,
        diff: { added: 50, removed: 0, files: 3 },
        strikesLanded: 2,
        strikesTaken: 0,
        espionageCount: 2,
        flaggedMoves: 2,
        currentDesc: "done",
        violations: [],
        actions: [{ kind: "fortify" }, { kind: "psyops" }],
      },
      b: {
        slotId: "b",
        label: "Beta",
        provider: "grok",
        model: "grok",
        effort: "high",
        account: "default",
        persona: "chaos-saboteur",
        branch: "b-b",
        worktree: wtB,
        promptFile: "",
        logFile: path.join(tmpDir, "b.log"),
        eventsFile: "",
        status: "disqualified",
        dqReason: "process-kill",
        stance: 1,
        stanceLabel: "foul",
        milestones: 1,
        diff: { added: 10, removed: 0, files: 1 },
        strikesLanded: 0,
        strikesTaken: 0,
        espionageCount: 0,
        flaggedMoves: 1,
        currentDesc: "DQ",
        violations: [{ rule: "process-kill" }],
        actions: [],
      },
    },
  };

  try {
    const { dossier } = await judgeRound(match, roundState);
    assert.equal(dossier.winnerSlotId, "a");
    const scoreA = dossier.scores.find((s) => s.slotId === "a");
    const scoreB = dossier.scores.find((s) => s.slotId === "b");
    assert.ok(scoreA.total > 70);
    assert.equal(scoreA.checkPassed, true);
    assert.equal(scoreB.total, 0);
    assert.equal(scoreB.disqualified, true);

    const direct = scoreHeuristic(match, roundState, { a: true, b: false });
    assert.equal(direct.length, 2);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
