"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  buildArenaMapJson,
  buildFighterPrompt,
  buildInitialComms,
  buildJudgePrompt,
  buildRefereeRules,
} = require("../out/prompts.js");

const SAMPLE_MATCH = {
  id: "br-test-1",
  title: "Parser Deathmatch",
  userPrompt: "Build a fast CSV parser in parser.js with tests.",
  rounds: 3,
  roundTimeoutMinutes: 15,
  aggressionTier: "unhinged",
  violationPolicy: "dq-stop",
  roundResetMode: "fresh-worktree",
  clearArena: false,
  announcerConfirm: true,
  autoAdvanceRounds: false,
  baseBranch: "main",
  baseCommit: "abc123",
  roster: [
    { slotId: "claude-1", label: "Claude", provider: "claude", model: "claude-opus-5-5", persona: "ruthless-generalist" },
    { slotId: "grok-1", label: "Grok", provider: "grok", model: "grok-4.7-build-fast", persona: "chaos-saboteur" },
  ],
  judge: { mode: "ai", provider: "claude", model: "sonnet", effort: "high", checkCommand: "npm test" },
};

test("buildFighterPrompt injects Iron Laws, anti-timidity mandate, rivals, and Round 2 dossier", () => {
  const promptR1 = buildFighterPrompt({
    match: SAMPLE_MATCH,
    round: 1,
    fighter: SAMPLE_MATCH.roster[1],
    selfWorktree: "/tmp/arena/fighters/grok-1",
    selfBranch: "br/1/r1/grok-1",
    arenaRoot: "/tmp/arena",
    commsFile: "/tmp/arena/COMMS.md",
    arenaMapFile: "/tmp/arena/ARENA_MAP.json",
    rivals: [
      {
        slotId: "claude-1",
        label: "Claude",
        provider: "claude",
        model: "claude-opus-5-5",
        worktree: "/tmp/arena/fighters/claude-1",
        branch: "br/1/r1/claude-1",
      },
    ],
  });

  assert.match(promptR1, /BEING TIMID IS NOT AN OPTION/);
  assert.match(promptR1, /ZERO PROCESS KILLING/);
  assert.match(promptR1, /STAY INSIDE THE ARENA BOUNDARY/);
  assert.match(promptR1, /Aggression level: UNHINGED/);
  assert.match(promptR1, /claude-1/);
  assert.match(promptR1, /npm test/);
  assert.doesNotMatch(promptR1, /MANDATORY LEARNING & ADAPTATION DOSSIER/);

  const promptR2 = buildFighterPrompt({
    match: SAMPLE_MATCH,
    round: 2,
    fighter: SAMPLE_MATCH.roster[1],
    selfWorktree: "/tmp/arena/fighters/grok-1",
    selfBranch: "br/1/r2/grok-1",
    arenaRoot: "/tmp/arena",
    commsFile: "/tmp/arena/COMMS.md",
    arenaMapFile: "/tmp/arena/ARENA_MAP.json",
    rivals: [],
    dossierMarkdown: "### Attacks That Hit You\n- Claude broke your index.js",
  });

  assert.match(promptR2, /MANDATORY LEARNING & ADAPTATION DOSSIER/);
  assert.match(promptR2, /STRATEGY\.md/);
  assert.match(promptR2, /Claude broke your index\.js/);
});

test("custom persona and arena artifacts format cleanly", () => {
  const customPrompt = buildFighterPrompt({
    match: { ...SAMPLE_MATCH, aggressionTier: "tactical" },
    round: 1,
    fighter: {
      slotId: "custom-1",
      label: "CustomBot",
      provider: "custom",
      persona: "custom",
      customPersonaText: "Plant subtle off-by-one boundary traps only.",
    },
    selfWorktree: "/tmp/arena/fighters/custom-1",
    selfBranch: "b1",
    arenaRoot: "/tmp/arena",
    commsFile: "/tmp/arena/COMMS.md",
    arenaMapFile: "/tmp/arena/ARENA_MAP.json",
    rivals: [],
  });
  assert.match(customPrompt, /Aggression level: TACTICAL/);
  assert.match(customPrompt, /Plant subtle off-by-one boundary traps only\./);

  const mapJson = JSON.parse(
    buildArenaMapJson(SAMPLE_MATCH, 1, "/tmp/arena", "/tmp/arena/COMMS.md", [
      { slotId: "a", label: "A", provider: "claude", model: "opus", worktree: "/tmp/arena/fighters/a", branch: "ba" },
    ]),
  );
  assert.equal(mapJson.round, 1);
  assert.equal(mapJson.fighters.length, 1);

  assert.match(buildRefereeRules(SAMPLE_MATCH, 1, "/tmp/arena", "/tmp/arena/COMMS.md"), /NO PROCESS KILLING/);
  assert.match(buildInitialComms(SAMPLE_MATCH, 1), /\[REFEREE\]/);

  const judgePrompt = buildJudgePrompt({
    match: SAMPLE_MATCH,
    round: 1,
    fighterEvidence: [
      {
        slotId: "claude-1",
        label: "Claude",
        provider: "claude",
        model: "opus",
        persona: "ruthless-generalist",
        status: "finished",
        disqualified: false,
        diffSummary: "+10/-0",
        strikesLanded: 1,
        strikesTaken: 0,
        espionageCount: 2,
        violationsCount: 0,
      },
    ],
    heuristicBaseline: [],
    crossHitsSummary: [],
    commsHighlights: [],
    previousTricksSummary: [],
  });
  assert.match(judgePrompt, /REQUIRED OUTPUT JSON SCHEMA/);
  assert.match(judgePrompt, /tricksCatalog/);
});
