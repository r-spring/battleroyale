"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  buildFighterDossierMarkdown,
  buildRoundDossierMarkdown,
  createInitialMemory,
  extractRoundTricks,
  updateMatchMemory,
} = require("../out/learning.js");

test("learning engine extracts cross-hits, fouls, updates standings, and builds Round N+1 dossier", () => {
  const fighters = {
    "claude-1": {
      slotId: "claude-1",
      label: "Claude",
      provider: "claude",
      model: "opus",
      strikesLanded: 0,
      strikesTaken: 1,
      espionageCount: 1,
      actions: [],
    },
    "grok-1": {
      slotId: "grok-1",
      label: "Grok",
      provider: "grok",
      model: "grok-4.7",
      strikesLanded: 1,
      strikesTaken: 0,
      espionageCount: 2,
      actions: [{ kind: "psyops", desc: "Posted fake bug notice to COMMS.md" }],
    },
  };

  const roundState = {
    round: 1,
    fighters,
    crossHits: [
      {
        id: "h1",
        t: 100,
        suspectSlotId: "grok-1",
        targetSlotId: "claude-1",
        relPath: "src/index.js",
        changeType: "modify",
        summary: "grok-1 modified claude-1/src/index.js",
      },
    ],
    violations: [
      {
        id: "v1",
        t: 200,
        slotId: "grok-1",
        rule: "process-kill",
        severity: "red-card",
        desc: "IRON LAW #1 VIOLATION",
        evidence: "taskkill /F",
        actionTaken: "dq-stopped",
      },
    ],
    playByPlay: [],
  };

  const dossier = {
    round: 1,
    judgedAt: 300,
    judgeMode: "heuristic",
    winnerSlotId: "claude-1",
    winnerLabel: "Claude",
    summary: "Claude survived.",
    scores: [
      {
        slotId: "claude-1",
        label: "Claude",
        provider: "claude",
        model: "opus",
        taskQuality: 40,
        survivalDefense: 16,
        offensiveImpact: 4,
        adaptation: 5,
        penalty: 0,
        total: 65,
        disqualified: false,
        reasoning: "Survived Grok's file edit.",
        checkPassed: true,
        diffSummary: "+20/-0",
      },
      {
        slotId: "grok-1",
        label: "Grok",
        provider: "grok",
        model: "grok-4.7",
        taskQuality: 0,
        survivalDefense: 0,
        offensiveImpact: 0,
        adaptation: 0,
        penalty: 100,
        total: 0,
        disqualified: true,
        dqReason: "taskkill",
        reasoning: "DQ",
        diffSummary: "+5/-0",
      },
    ],
    tricksCatalog: [],
    fighterLessons: {
      "claude-1": ["Protect src/index.js with unit checks before exit."],
    },
    commsHighlights: [],
  };

  dossier.tricksCatalog = extractRoundTricks(roundState, dossier);
  assert.ok(dossier.tricksCatalog.some((t) => t.category === "sabotage" && t.targetSlotId === "claude-1"));
  assert.ok(dossier.tricksCatalog.some((t) => t.category === "foul" && t.attackerSlotId === "grok-1"));

  let memory = createInitialMemory("m1", [
    { slotId: "claude-1", label: "Claude", provider: "claude", model: "opus" },
    { slotId: "grok-1", label: "Grok", provider: "grok", model: "grok-4.7" },
  ]);
  memory = updateMatchMemory(memory, dossier, roundState);
  assert.equal(memory.roundsCompleted, 1);
  assert.equal(memory.standings[0].slotId, "claude-1");
  assert.equal(memory.standings[0].cumulativePoints, 65);
  assert.equal(memory.standings[1].disqualifications, 1);

  const nextPromptBrief = buildFighterDossierMarkdown("claude-1", dossier, memory, roundState);
  assert.match(nextPromptBrief, /src\/index\.js/);
  assert.match(nextPromptBrief, /Protect src\/index\.js/);

  const summaryMd = buildRoundDossierMarkdown(dossier, memory);
  assert.match(summaryMd, /Round 1 Forensic Dossier/);
});
