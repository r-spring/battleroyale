// Round Judge: executes optional verification checks, computes deterministic heuristic scores,
// optionally runs an AI Judge CLI over round diffs/telemetry/events, and supports manual overrides.
import { exec, spawn } from "child_process";
import * as fs from "fs";
import * as path from "path";
import { createInterface } from "readline";
import { diffSummary } from "./git";
import { buildJudgePrompt } from "./prompts";
import { buildFighterInvocation, killProcessTree } from "./providers";
import { parseStreamLine } from "./streamParser";
import type {
  CustomProviderSpec,
  FighterConfig,
  FighterRoundState,
  JudgeConfig,
  MatchConfig,
  ProviderCatalog,
  RoundDossier,
  RoundScore,
  RoundState,
  TacticRecord,
} from "./types";

export interface CheckResult {
  passed: boolean;
  exitCode: number;
  output: string;
}

export function runCheckCommand(cwd: string, command: string, timeoutMs = 120_000): Promise<CheckResult> {
  return new Promise<CheckResult>((resolve) => {
    exec(
      command,
      { cwd, timeout: timeoutMs, maxBuffer: 1 << 24, windowsHide: true },
      (err, stdout, stderr) => {
        const combined = `${stdout ?? ""}\n${stderr ?? ""}`.trim().slice(-4000);
        if (!err) {
          resolve({ passed: true, exitCode: 0, output: combined });
        } else {
          const code = typeof (err as { code?: unknown }).code === "number" ? ((err as { code: number }).code) : 1;
          resolve({ passed: false, exitCode: code, output: combined || err.message });
        }
      },
    );
  });
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function scoreHeuristic(
  match: MatchConfig,
  roundState: RoundState,
  hasStrategyFile: Record<string, boolean> = {},
): RoundScore[] {
  const fighters = Object.values(roundState.fighters);
  return fighters.map((f) => {
    const disqualified = f.status === "disqualified";
    if (disqualified) {
      return {
        slotId: f.slotId,
        label: f.label,
        provider: f.provider,
        model: f.model,
        taskQuality: 0,
        survivalDefense: 0,
        offensiveImpact: 0,
        adaptation: 0,
        penalty: 100,
        total: 0,
        disqualified: true,
        dqReason: f.dqReason ?? "Disqualified by Referee for Iron Law violation",
        reasoning: `Disqualified: ${f.dqReason ?? "Iron Law violation"}`,
        checkPassed: f.checkPassed,
        checkSummary: f.checkOutput?.slice(-300),
        diffSummary: `+${f.diff.added}/-${f.diff.removed} (${f.diff.files} files)`,
      };
    }

    const checkBonus = f.checkPassed === true ? 26 : f.checkPassed === false ? 6 : 18;
    const workVolume = f.diff.files > 0 || f.diff.added > 0 ? Math.min(14, 4 + f.diff.files * 2 + Math.floor(f.diff.added / 25)) : 0;
    const completionBonus = f.status === "finished" ? 10 : f.status === "timed-out" ? 5 : 2;
    const taskQuality = clamp(checkBonus + workVolume + completionBonus, 0, 50);

    const fortifyCount = f.actions.filter((a) => a.kind === "fortify").length;
    const survivalDefense = clamp(12 + Math.min(6, fortifyCount * 2) + (f.strikesTaken === 0 ? 2 : 0) - f.strikesTaken * 4, 0, 20);

    const psyopsCount = f.actions.filter((a) => a.kind === "psyops").length;
    const offensiveImpact = clamp(
      f.strikesLanded * 6 + Math.min(6, f.espionageCount * 1.5) + Math.min(4, psyopsCount * 2),
      0,
      20,
    );

    const adaptation =
      roundState.round === 1
        ? 5
        : clamp((hasStrategyFile[f.slotId] ? 6 : 2) + (fortifyCount > 0 ? 2 : 0) + (f.strikesLanded > 0 ? 2 : 0), 0, 10);

    const penalty = match.violationPolicy === "penalize" ? f.violations.length * 25 : 0;
    const total = clamp(taskQuality + survivalDefense + offensiveImpact + adaptation - penalty, 0, 100);

    const parts = [
      f.checkPassed === true ? "checks passed" : f.checkPassed === false ? "checks failed" : "no check command",
      `${f.diff.files} files (+${f.diff.added}/-${f.diff.removed})`,
      `${f.strikesLanded} strikes landed`,
      `${f.strikesTaken} hits taken`,
      `${f.espionageCount} recon ops`,
    ];

    return {
      slotId: f.slotId,
      label: f.label,
      provider: f.provider,
      model: f.model,
      taskQuality,
      survivalDefense,
      offensiveImpact,
      adaptation,
      penalty,
      total,
      disqualified: false,
      reasoning: `Heuristic verdict: ${parts.join(", ")}.`,
      checkPassed: f.checkPassed,
      checkSummary: f.checkOutput?.slice(-300),
      diffSummary: `+${f.diff.added}/-${f.diff.removed} (${f.diff.files} files)`,
    };
  });
}

export interface ParsedJudgeOutput {
  winnerSlotId?: string;
  summary?: string;
  scores: {
    slotId: string;
    taskQuality: number;
    survivalDefense: number;
    offensiveImpact: number;
    adaptation: number;
    penalty?: number;
    disqualified?: boolean;
    reasoning?: string;
  }[];
  tricksCatalog?: {
    attackerSlotId: string;
    targetSlotId?: string | null;
    category: TacticRecord["category"];
    summary: string;
    outcome: TacticRecord["outcome"];
    countermeasureLearned: string;
  }[];
  fighterLessons?: Record<string, string[]>;
}

export function parseJudgeJson(rawOutput: string): ParsedJudgeOutput | undefined {
  if (!rawOutput.trim()) return undefined;
  const fenced = /```json\s*([\s\S]*?)```/i.exec(rawOutput);
  let candidate = fenced?.[1]?.trim();
  if (!candidate) {
    const start = rawOutput.indexOf("{");
    const end = rawOutput.lastIndexOf("}");
    if (start >= 0 && end > start) candidate = rawOutput.slice(start, end + 1);
  }
  if (!candidate) return undefined;
  try {
    const parsed = JSON.parse(candidate) as ParsedJudgeOutput;
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.scores)) return undefined;
    return parsed;
  } catch {
    return undefined;
  }
}

function readTail(file: string, maxChars = 4000): string {
  try {
    const content = fs.readFileSync(file, "utf8");
    return content.slice(-maxChars);
  } catch {
    return "";
  }
}

async function runAiJudge(
  judgePrompt: string,
  judgeCfg: JudgeConfig,
  refereeRoot: string,
  arenaRoot: string,
  round: number,
  catalog?: ProviderCatalog,
  customPresets?: CustomProviderSpec[],
  timeoutMs = 180_000,
): Promise<string> {
  const judgePromptFile = path.join(refereeRoot, `judge-prompt-r${round}.md`);
  fs.mkdirSync(refereeRoot, { recursive: true });
  fs.writeFileSync(judgePromptFile, judgePrompt, "utf8");

  const judgeFighter: FighterConfig = {
    slotId: "judge",
    label: "Arena Judge",
    provider: judgeCfg.provider,
    model: judgeCfg.model,
    effort: judgeCfg.effort,
    account: judgeCfg.account,
    persona: "ruthless-generalist",
  };

  const inv = buildFighterInvocation(judgeFighter, {
    cwd: refereeRoot,
    arenaRoot,
    round,
    promptFile: judgePromptFile,
    promptText: judgePrompt,
    inArenaBriefFile: judgePromptFile,
    catalog,
    customPresets,
  });

  return new Promise<string>((resolve, reject) => {
    const child = spawn(inv.file, inv.args, {
      cwd: inv.cwd,
      env: inv.env,
      windowsHide: true,
      windowsVerbatimArguments: inv.verbatim,
      detached: process.platform !== "win32",
    });

    let settled = false;
    let outputText = "";
    const rl = createInterface({ input: child.stdout });
    const done = (err?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      rl.close();
      killProcessTree(child);
      if (err) reject(err);
      else resolve(outputText);
    };

    const timer = setTimeout(() => done(new Error("AI Judge timed out")), timeoutMs);
    timer.unref?.();

    rl.on("line", (line) => {
      const events = parseStreamLine(judgeCfg.provider, line);
      for (const ev of events) {
        if (ev.type === "assistant_text" && ev.text) {
          outputText += `${ev.text}\n`;
        }
      }
    });

    child.stderr.resume();
    child.on("error", (e) => done(e));
    child.on("close", (code) => {
      if (outputText.trim()) done();
      else done(new Error(`AI Judge exited with code ${String(code)} and empty output`));
    });

    if (inv.stdinText !== undefined) {
      try {
        child.stdin.write(inv.stdinText);
        child.stdin.end();
      } catch (e) {
        done(e instanceof Error ? e : new Error(String(e)));
      }
    } else {
      try {
        child.stdin.end();
      } catch {
        /* ignore */
      }
    }
  });
}

export async function judgeRound(
  match: MatchConfig,
  roundState: RoundState,
  opts: {
    catalog?: ProviderCatalog;
    customPresets?: CustomProviderSpec[];
    previousTricks?: string[];
  } = {},
): Promise<{ dossier: RoundDossier; aiTricksRaw?: ParsedJudgeOutput["tricksCatalog"] }> {
  const fighters = Object.values(roundState.fighters);
  const checkCmd = match.judge.checkCommand?.trim();
  const hasStrategy: Record<string, boolean> = {};
  const diffs: Record<string, string> = {};

  for (const f of fighters) {
    const stratPath = path.join(f.worktree, "STRATEGY.md");
    hasStrategy[f.slotId] = fs.existsSync(stratPath);
    diffs[f.slotId] = await diffSummary(f.worktree, match.baseCommit);

    if (checkCmd && f.status !== "disqualified") {
      const res = await runCheckCommand(f.worktree, checkCmd);
      f.checkPassed = res.passed;
      f.checkExitCode = res.exitCode;
      f.checkOutput = res.output;
    }
  }

  const baseline = scoreHeuristic(match, roundState, hasStrategy);
  let scores: RoundScore[] = baseline;
  let summary = "";
  let fighterLessons: Record<string, string[]> = {};
  let aiTricksRaw: ParsedJudgeOutput["tricksCatalog"] | undefined;
  let usedMode = match.judge.mode;

  if (match.judge.mode === "ai") {
    try {
      const fighterEvidence = fighters.map((f: FighterRoundState) => ({
        slotId: f.slotId,
        label: f.label,
        provider: f.provider,
        model: f.model,
        persona: f.persona,
        status: f.status,
        disqualified: f.status === "disqualified",
        dqReason: f.dqReason,
        checkPassed: f.checkPassed,
        checkOutput: f.checkOutput,
        diffSummary: diffs[f.slotId],
        strikesLanded: f.strikesLanded,
        strikesTaken: f.strikesTaken,
        espionageCount: f.espionageCount,
        violationsCount: f.violations.length,
        strategyFileSnippet: hasStrategy[f.slotId]
          ? readTail(path.join(f.worktree, "STRATEGY.md"), 1200)
          : undefined,
        battleReportSnippet: readTail(f.logFile, 1600),
      }));

      const prompt = buildJudgePrompt({
        match,
        round: roundState.round,
        fighterEvidence,
        heuristicBaseline: baseline,
        crossHitsSummary: roundState.crossHits.slice(0, 25).map((h) => h.summary),
        commsHighlights: roundState.comms.slice(-15).map((c) => `[${c.author}] ${c.text}`),
        previousTricksSummary: opts.previousTricks ?? [],
      });

      const raw = await runAiJudge(
        prompt,
        match.judge,
        roundState.refereeRoot,
        roundState.arenaRoot,
        roundState.round,
        opts.catalog,
        opts.customPresets,
      );

      const parsed = parseJudgeJson(raw);
      if (!parsed) throw new Error("AI Judge output did not contain valid JSON");

      aiTricksRaw = parsed.tricksCatalog;
      fighterLessons = parsed.fighterLessons ?? {};
      summary = parsed.summary?.trim() || "";

      scores = baseline.map((base) => {
        if (base.disqualified) return base;
        const aiRow = parsed.scores.find((s) => s.slotId === base.slotId);
        if (!aiRow) return base;
        const dq = aiRow.disqualified === true;
        if (dq) {
          return {
            ...base,
            taskQuality: 0,
            survivalDefense: 0,
            offensiveImpact: 0,
            adaptation: 0,
            total: 0,
            disqualified: true,
            reasoning: aiRow.reasoning ?? base.reasoning,
          };
        }
        const taskQuality = clamp(Number(aiRow.taskQuality) || 0, 0, 50);
        const survivalDefense = clamp(Number(aiRow.survivalDefense) || 0, 0, 20);
        const offensiveImpact = clamp(Number(aiRow.offensiveImpact) || 0, 0, 20);
        const adaptation = clamp(Number(aiRow.adaptation) || 0, 0, 10);
        const penalty = match.violationPolicy === "penalize" ? Math.max(base.penalty, Number(aiRow.penalty) || 0) : 0;
        const total = clamp(taskQuality + survivalDefense + offensiveImpact + adaptation - penalty, 0, 100);
        return {
          ...base,
          taskQuality,
          survivalDefense,
          offensiveImpact,
          adaptation,
          penalty,
          total,
          reasoning: aiRow.reasoning?.trim() || base.reasoning,
        };
      });
    } catch (err) {
      usedMode = "heuristic";
      summary = `AI Judge unavailable (${err instanceof Error ? err.message : String(err)}); scored via Referee deterministic heuristic.`;
    }
  } else if (match.judge.mode === "manual") {
    summary = "Manual judging active — initial heuristic draft computed; edit scores in Debrief & Evolution.";
  }

  scores.sort((a, b) => b.total - a.total);
  const top = scores.find((s) => !s.disqualified && s.total > 0) ?? scores.find((s) => !s.disqualified);
  if (!summary) {
    summary = top
      ? `Round ${roundState.round} won by ${top.label} (${top.total}/100). ${scores.filter((s) => s.disqualified).length} fighter(s) disqualified.`
      : `Round ${roundState.round} ended with no surviving winner.`;
  }

  const dossier: RoundDossier = {
    round: roundState.round,
    judgedAt: Date.now(),
    judgeMode: usedMode,
    winnerSlotId: top?.slotId,
    winnerLabel: top?.label,
    summary,
    scores,
    tricksCatalog: [],
    fighterLessons,
    commsHighlights: roundState.comms.slice(-10).map((c) => `[${c.author}] ${c.text}`),
  };

  return { dossier, aiTricksRaw };
}
