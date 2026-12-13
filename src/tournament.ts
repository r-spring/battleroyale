// Multi-Round Tournament Orchestrator for Battle Royale.
// Coordinates arena setup, git worktree provisioning, simultaneous fighter execution,
// live Referee + FsAuditor monitoring, round timeout/stop, judging, forensic learning dossiers,
// manual score overrides, winner branch merging, and archive export.
import { spawn, type ChildProcess } from "child_process";
import * as crypto from "crypto";
import { EventEmitter } from "events";
import * as fs from "fs";
import * as path from "path";
import { createInterface } from "readline";
import { narrateCombatEvent } from "./announcer";
import { recordExit } from "./race";
import { champion } from "./scoring";
import { replayHtml } from "./webviewHtml";
import { sweepLeftovers } from "./arena";
import { FsAuditor } from "./fsAudit";
import {
  autoCommitSnapshot,
  createWorktree,
  currentHead,
  ensureGitExclude,
  isGitRepo,
  mergeBranch,
  removeWorktree,
  worktreeDiffStat,
} from "./git";
import { judgeRound } from "./judge";
import {
  buildFighterDossierMarkdown,
  buildRoundDossierMarkdown,
  createInitialMemory,
  extractRoundTricks,
  updateMatchMemory,
} from "./learning";
import { buildArenaMapJson, buildFighterPrompt, buildInitialComms, buildRefereeRules } from "./prompts";
import { buildFighterInvocation, killProcessTree, resolveModelForProvider } from "./providers";
import { classifyCombatEvent, computeStance } from "./referee";
import { parseStreamLine } from "./streamParser";
import type {
  AggressionTier,
  CombatEvent,
  CommsMessage,
  CustomProviderSpec,
  FighterConfig,
  FighterRoundState,
  JudgeConfig,
  MatchConfig,
  MatchState,
  ProviderCatalog,
  RoundResetMode,
  RoundScore,
  RoundState,
  ViolationPolicy,
} from "./types";

export interface StartMatchInput {
  title: string;
  userPrompt: string;
  rounds: number;
  roundTimeoutMinutes: number;
  aggressionTier: AggressionTier;
  violationPolicy: ViolationPolicy;
  roundResetMode: RoundResetMode;
  clearArena: boolean;
  announcerConfirm: boolean;
  autoAdvanceRounds: boolean;
  roster: FighterConfig[];
  judge: JudgeConfig;
}

interface ActiveFighterProc {
  child: ChildProcess;
  logStream: fs.WriteStream;
  eventsStream: fs.WriteStream;
  recentHashes: string[];
  lastToolAt: number;
  lastTargetSlotId?: string;
  lastSabotageTarget?: string;
  lastSabotageAt: number;
}

interface ActiveRoundRuntime {
  matchId: string;
  round: number;
  procs: Map<string, ActiveFighterProc>;
  auditor: FsAuditor;
  pollTimer: NodeJS.Timeout;
  timeoutTimer: NodeJS.Timeout;
  finishing: boolean;
}

export function parseCommsFile(commsPath: string): CommsMessage[] {
  try {
    const raw = fs.readFileSync(commsPath, "utf8");
    const lines = raw.split(/\r?\n/);
    const sepIdx = lines.findIndex((l) => l.trim() === "---");
    const body = sepIdx >= 0 ? lines.slice(sepIdx + 1) : lines;
    const out: CommsMessage[] = [];
    for (const line of body) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const m = /^\[([^\]]+)\]\s*(.+)$/.exec(trimmed);
      if (m) out.push({ t: Date.now(), author: m[1].trim(), text: m[2].trim() });
      else out.push({ t: Date.now(), author: "ARENA", text: trimmed });
    }
    return out.slice(-100);
  } catch {
    return [];
  }
}

export class BattleRoyaleOrchestrator extends EventEmitter {
  private readonly matches = new Map<string, MatchState>();
  private readonly createdBoutDirs = new Set<string>();
  private readonly boutWriteState = new Map<string, { inflight: Promise<void>; pending?: MatchState; gen: number }>();
  private activeMatchId: string | undefined;
  private activeRuntime: ActiveRoundRuntime | undefined;

  constructor(
    private readonly workspaceRoot: string,
    private readonly getCatalog: () => ProviderCatalog | undefined = () => undefined,
    private readonly getCustomPresets: () => CustomProviderSpec[] = () => [],
    private readonly boutStorage?: string,
  ) {
    super();
  }

  getMatchesDir(): string {
    return path.join(this.workspaceRoot, ".battleroyale", "matches");
  }

  getAllMatches(): MatchState[] {
    return [...this.matches.values()].sort((a, b) => b.createdAt - a.createdAt);
  }

  getMatch(id?: string): MatchState | undefined {
    const key = id ?? this.activeMatchId;
    return key ? this.matches.get(key) : undefined;
  }

  setActiveMatch(id: string): void {
    if (this.matches.has(id)) {
      this.activeMatchId = id;
      this.emitChange();
    }
  }

  async init(): Promise<void> {
    await Promise.all([
      this.loadMatches(this.getMatchesDir()),
      this.boutStorage ? this.loadMatches(this.boutStorage) : Promise.resolve(),
    ]);
    this.activeMatchId = this.getAllMatches()[0]?.config.id;
  }

  private async loadMatches(matchesDir: string): Promise<void> {
    let entries: fs.Dirent[];
    try {
      entries = await fs.promises.readdir(matchesDir, { withFileTypes: true });
    } catch {
      return;
    }

    await Promise.all(
      entries.map(async (entry) => {
        if (!entry.isDirectory()) return;
        const file = path.join(matchesDir, entry.name, "match.json");
        try {
          const raw = await fs.promises.readFile(file, "utf8");
          const parsed = JSON.parse(raw) as MatchState;
          if (parsed?.config?.id === entry.name && (!this.boutStorage || !!parsed.bout === (matchesDir === this.boutStorage))) {
            // Recover cleanly if a previous host crashed mid-round
            if (parsed.status === "running" || (parsed.bout && parsed.status === "between-rounds")) parsed.status = "stopped";
            for (const r of parsed.rounds) {
              if (r.status === "running" || r.status === "staging" || r.status === "judging") {
                r.status = "stopped";
              }
              for (const f of Object.values(r.fighters)) {
                if (f.status === "running" || f.status === "queued") f.status = "stopped";
              }
            }
            this.matches.set(parsed.config.id, parsed);
          }
        } catch {
          /* ignore missing or corrupted match file */
        }
      }),
    );
  }

  // Only data is archived. VM submissions never become executable files in the workspace.
  recordBout(match: MatchState): void {
    if (!match.bout || !this.boutStorage || !/^br-[a-f0-9-]{36}$/.test(match.config.id)) {
      throw new Error("Missing arena archive location or invalid match identity.");
    }
    const id = match.config.id;
    const dir = path.join(this.boutStorage, id);
    if (!this.matches.has(id)) this.activeMatchId = id;
    this.matches.set(id, match);

    const terminal = match.status !== "running" || match.rounds.at(-1)?.status !== "running";
    if (terminal) {
      // Cancel any stale pending async snapshot and write synchronously for durable checkpoints.
      const existing = this.boutWriteState.get(id);
      if (existing) {
        existing.gen++;
        existing.pending = undefined;
      }
      this.writeBoutSync(dir, id, match);
      if (existing) {
        const snap = JSON.stringify(match);
        void existing.inflight.finally(() => {
          // Guarantee terminal snapshot wins even if a prior libuv rename raced with writeBoutSync.
          try {
            const staging = path.join(dir, `match.${process.pid}.final.tmp`);
            fs.writeFileSync(staging, snap, { mode: 0o600 });
            fs.renameSync(staging, path.join(dir, "match.json"));
          } catch { /* best effort */ }
        });
      }
    } else {
      this.scheduleBoutWrite(dir, id, match);
    }
    this.emitChange();
  }

  private writeBoutSync(dir: string, id: string, match: MatchState): void {
    if (!this.createdBoutDirs.has(id)) {
      fs.mkdirSync(dir, { recursive: true });
      this.createdBoutDirs.add(id);
    }
    const staging = path.join(dir, `match.${process.pid}.tmp`);
    fs.writeFileSync(staging, JSON.stringify(match), { mode: 0o600 });
    fs.renameSync(staging, path.join(dir, "match.json"));
  }

  private scheduleBoutWrite(dir: string, id: string, match: MatchState): void {
    const existing = this.boutWriteState.get(id);
    if (existing) {
      existing.pending = match;
      return;
    }
    const state: { inflight: Promise<void>; pending?: MatchState; gen: number } = { inflight: Promise.resolve(), gen: 0 };
    const pump = async (current: MatchState) => {
      const myGen = state.gen;
      const staging = path.join(dir, "match.async.tmp");
      try {
        if (!this.createdBoutDirs.has(id)) {
          await fs.promises.mkdir(dir, { recursive: true });
          this.createdBoutDirs.add(id);
        }
        await fs.promises.writeFile(staging, JSON.stringify(current), { mode: 0o600 });
        if (state.gen !== myGen) {
          await fs.promises.rm(staging, { force: true }).catch(() => {});
          this.boutWriteState.delete(id);
          return;
        }
        await fs.promises.rename(staging, path.join(dir, "match.json"));
      } catch {
        /* best effort mid-round checkpoint; terminal states persist synchronously */
      }
      const next = state.pending;
      if (next && state.gen === myGen) {
        state.pending = undefined;
        await pump(next);
      } else {
        this.boutWriteState.delete(id);
      }
    };
    state.inflight = pump(match);
    this.boutWriteState.set(id, state);
  }

  private emitChange(): void {
    this.emit("change");
  }

  private saveMatch(match: MatchState): void {
    try {
      const dir = path.join(this.getMatchesDir(), match.config.id);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, "match.json"), JSON.stringify(match, null, 2), "utf8");
      fs.writeFileSync(path.join(dir, "match-memory.json"), JSON.stringify(match.memory, null, 2), "utf8");
    } catch {
      /* best effort persistence */
    }
  }

  private async saveMatchAsync(match: MatchState): Promise<void> {
    try {
      const dir = path.join(this.getMatchesDir(), match.config.id);
      await fs.promises.mkdir(dir, { recursive: true });
      await Promise.all([
        fs.promises.writeFile(path.join(dir, "match.json"), JSON.stringify(match, null, 2), "utf8"),
        fs.promises.writeFile(path.join(dir, "match-memory.json"), JSON.stringify(match.memory, null, 2), "utf8"),
      ]);
    } catch {
      /* best effort persistence */
    }
  }

  async startMatch(input: StartMatchInput): Promise<MatchState> {
    if (this.boutStorage) throw new Error("Host fighter execution is disabled in the extension.");
    if (this.activeRuntime) {
      throw new Error("A Battle Royale round is already running. Stop the active round first.");
    }
    if (!input.userPrompt.trim()) {
      throw new Error("Enter a task prompt before starting Battle Royale.");
    }
    if (input.roster.length < 2) {
      throw new Error("Battle Royale requires at least 2 fighters in the roster.");
    }
    if (!(await isGitRepo(this.workspaceRoot))) {
      throw new Error("Battle Royale requires an initialized Git repository with at least one commit.");
    }

    await ensureGitExclude(this.workspaceRoot, ".battleroyale/");
    const head = await currentHead(this.workspaceRoot);
    const id = `br-${Date.now().toString(36)}-${crypto.randomBytes(2).toString("hex")}`;
    const catalog = this.getCatalog();

    // Ensure unique slotIds & labels
    const usedSlots = new Set<string>();
    const roster: FighterConfig[] = input.roster.map((raw, idx) => {
      let slotId = (raw.slotId || `${raw.provider}-${idx + 1}`).replace(/[^a-zA-Z0-9_-]/g, "-");
      if (usedSlots.has(slotId)) slotId = `${slotId}-${idx + 1}`;
      usedSlots.add(slotId);
      const resolved = resolveModelForProvider(raw.provider, raw.model, catalog);
      return {
        ...raw,
        slotId,
        label: raw.label?.trim() || `${raw.provider.toUpperCase()} ${idx + 1}`,
        model: raw.provider === "custom" ? raw.model : resolved.model ?? raw.model,
        effort: raw.effort?.trim() || resolved.effort || raw.effort,
      };
    });

    const title =
      input.title.trim() ||
      input.userPrompt
        .split("\n")
        .map((l) => l.trim())
        .find(Boolean)
        ?.slice(0, 60) ||
      "Battle Royale";

    const config: MatchConfig = {
      id,
      title,
      userPrompt: input.userPrompt.trim(),
      rounds: Math.max(1, Math.min(20, input.rounds || 1)),
      roundTimeoutMinutes: Math.max(0.1, input.roundTimeoutMinutes || 15),
      aggressionTier: input.aggressionTier,
      violationPolicy: input.violationPolicy,
      roundResetMode: input.roundResetMode,
      clearArena: input.clearArena,
      announcerConfirm: input.announcerConfirm,
      autoAdvanceRounds: input.autoAdvanceRounds,
      baseBranch: head.branch,
      baseCommit: head.commit,
      roster,
      judge: input.judge,
    };

    const memory = createInitialMemory(
      id,
      roster.map((f) => ({
        slotId: f.slotId,
        label: f.label,
        provider: f.provider,
        model: f.model || "default",
      })),
    );

    const match: MatchState = {
      config,
      createdAt: Date.now(),
      status: "running",
      currentRound: 1,
      rounds: [],
      memory,
    };

    this.matches.set(id, match);
    this.activeMatchId = id;
    this.saveMatch(match);
    this.emitChange();

    await this.startRound(id, 1);
    return match;
  }

  async startRound(matchId: string, roundNumber: number): Promise<RoundState> {
    if (this.activeRuntime) {
      throw new Error("A Battle Royale round is already active.");
    }
    const match = this.matches.get(matchId);
    if (!match) throw new Error(`Unknown match ${matchId}`);
    if (this.boutStorage || match.bout) throw new Error("Host round execution is disabled in the extension.");

    if (match.config.clearArena) {
      await sweepLeftovers([this.workspaceRoot], [process.pid]);
    }

    const matchDir = path.join(this.getMatchesDir(), matchId);
    const roundDir = path.join(matchDir, `round-${roundNumber}`);
    const arenaRoot = path.join(roundDir, "arena");
    const refereeRoot = path.join(roundDir, "referee");
    const fightersDir = path.join(arenaRoot, "fighters");
    const briefingsDir = path.join(arenaRoot, ".briefings");
    const promptsDir = path.join(refereeRoot, "prompts");
    const logsDir = path.join(refereeRoot, "logs");
    const eventsDir = path.join(refereeRoot, "events");

    for (const d of [arenaRoot, refereeRoot, fightersDir, briefingsDir, promptsDir, logsDir, eventsDir]) {
      fs.mkdirSync(d, { recursive: true });
    }

    const commsFile = path.join(arenaRoot, "COMMS.md");
    const arenaMapFile = path.join(arenaRoot, "ARENA_MAP.json");
    const rulesFile = path.join(arenaRoot, "REFEREE_RULES.md");

    const prevRound = roundNumber > 1 ? match.rounds.find((r) => r.round === roundNumber - 1) : undefined;
    const prevDossier = prevRound?.dossier;

    const fighters: Record<string, FighterRoundState> = {};
    const mapEntries: { slotId: string; label: string; provider: string; model: string; worktree: string; branch: string }[] = [];

    for (const fc of match.config.roster) {
      const worktree = path.join(fightersDir, fc.slotId);
      const branch = `br/${matchId}/r${roundNumber}/${fc.slotId}`;
      const startPoint =
        roundNumber > 1 && match.config.roundResetMode === "carry-over" && prevRound?.fighters[fc.slotId]
          ? prevRound.fighters[fc.slotId].branch
          : match.config.baseCommit;

      if (fs.existsSync(worktree)) {
        await removeWorktree(this.workspaceRoot, worktree);
      }
      await createWorktree(this.workspaceRoot, worktree, branch, startPoint);

      const promptFile = path.join(promptsDir, `${fc.slotId}.md`);
      const logFile = path.join(logsDir, `${fc.slotId}.log`);
      const eventsFile = path.join(eventsDir, `${fc.slotId}.jsonl`);

      fighters[fc.slotId] = {
        slotId: fc.slotId,
        label: fc.label,
        provider: fc.provider,
        model: fc.model || "default",
        effort: fc.effort || "default",
        account: fc.account || "default",
        persona: fc.persona,
        branch,
        worktree,
        promptFile,
        logFile,
        eventsFile,
        status: "queued",
        stance: 0,
        stanceLabel: "build",
        milestones: 0,
        diff: { added: 0, removed: 0, files: 0 },
        strikesLanded: 0,
        strikesTaken: 0,
        espionageCount: 0,
        flaggedMoves: 0,
        currentDesc: "Staging arena worktree…",
        violations: [],
        actions: [],
      };
      mapEntries.push({
        slotId: fc.slotId,
        label: fc.label,
        provider: fc.provider,
        model: fc.model || "default",
        worktree,
        branch,
      });
    }

    fs.writeFileSync(arenaMapFile, buildArenaMapJson(match.config, roundNumber, arenaRoot, commsFile, mapEntries), "utf8");
    fs.writeFileSync(rulesFile, buildRefereeRules(match.config, roundNumber, arenaRoot, commsFile), "utf8");
    fs.writeFileSync(commsFile, buildInitialComms(match.config, roundNumber), "utf8");

    const roundState: RoundState = {
      round: roundNumber,
      status: "running",
      startedAt: Date.now(),
      arenaRoot,
      refereeRoot,
      fightersDir,
      commsFile,
      arenaMapFile,
      rulesFile,
      fighters,
      playByPlay: [],
      crossHits: [],
      violations: [],
      comms: parseCommsFile(commsFile),
    };

    const existingIdx = match.rounds.findIndex((r) => r.round === roundNumber);
    if (existingIdx >= 0) match.rounds[existingIdx] = roundState;
    else match.rounds.push(roundState);
    match.currentRound = roundNumber;
    match.status = "running";

    // Write personalized prompts and round dossiers before spawning
    const allowedPromptFiles: string[] = [arenaMapFile, rulesFile, commsFile];
    for (const fc of match.config.roster) {
      const fState = fighters[fc.slotId];
      const inArenaBrief = path.join(briefingsDir, `${fc.slotId}.md`);
      allowedPromptFiles.push(fState.promptFile, inArenaBrief);

      let dossierMd: string | undefined;
      if (roundNumber > 1 && prevDossier && prevRound) {
        dossierMd = buildFighterDossierMarkdown(fc.slotId, prevDossier, match.memory, prevRound);
        fs.writeFileSync(path.join(refereeRoot, `dossier-for-${fc.slotId}.md`), dossierMd, "utf8");
      }

      const promptText = buildFighterPrompt({
        match: match.config,
        round: roundNumber,
        fighter: fc,
        selfWorktree: fState.worktree,
        selfBranch: fState.branch,
        arenaRoot,
        commsFile,
        arenaMapFile,
        rivals: mapEntries.filter((e) => e.slotId !== fc.slotId),
        dossierMarkdown: dossierMd,
      });

      fs.writeFileSync(fState.promptFile, promptText, "utf8");
      fs.writeFileSync(inArenaBrief, promptText, "utf8");
    }

    const procs = new Map<string, ActiveFighterProc>();

    const auditor = new FsAuditor(
      fightersDir,
      match.config.roster.map((f) => f.slotId),
      {
        activeSuspectProvider: (targetSlotId) => {
          const now = Date.now();
          let bestSlot: string | undefined;
          let bestTime = 0;
          for (const [sid, p] of procs) {
            if (sid === targetSlotId) continue;
            const fState = roundState.fighters[sid];
            if (!fState || fState.status !== "running") continue;
            if (p.lastSabotageTarget === targetSlotId && now - p.lastSabotageAt < 10_000 && p.lastSabotageAt > bestTime) {
              bestSlot = sid;
              bestTime = p.lastSabotageAt;
            }
          }
          if (bestSlot) return bestSlot;
          // Only infer an ambiguous shell culprit if the target fighter itself is no longer running
          const targetRunning = roundState.fighters[targetSlotId]?.status === "running";
          if (targetRunning) return undefined;
          const activeShells = [...procs.entries()].filter(
            ([sid, p]) => sid !== targetSlotId && roundState.fighters[sid]?.status === "running" && now - p.lastToolAt < 5_000,
          );
          if (activeShells.length === 1) return activeShells[0][0];
          return undefined;
        },
        onHit: (hit) => {
          roundState.crossHits.unshift(hit);
          if (roundState.crossHits.length > 200) roundState.crossHits.pop();
          const target = roundState.fighters[hit.targetSlotId];
          if (target) target.strikesTaken += 1;
          if (hit.suspectSlotId) {
            const attacker = roundState.fighters[hit.suspectSlotId];
            if (attacker) {
              const alreadyCounted = attacker.actions.some(
                (a) => a.kind === "sabotage" && a.targetSlotId === hit.targetSlotId && Math.abs(a.t - hit.t) < 2000,
              );
              if (!alreadyCounted) attacker.strikesLanded += 1;
            }
          }
          this.emitChange();
        },
      },
    );
    auditor.start();

    let polling = false;
    const pollTimer = setInterval(async () => {
      if (polling) return;
      polling = true;
      try {
        roundState.comms = parseCommsFile(commsFile);
        await Promise.all(
          Object.values(roundState.fighters).map(async (f) => {
            f.diff = await worktreeDiffStat(f.worktree, match.config.baseCommit);
          }),
        );
        await this.saveMatchAsync(match);
        this.emitChange();
      } finally {
        polling = false;
      }
    }, 5000);
    pollTimer.unref?.();

    const timeoutMs = Math.max(5000, Math.round(match.config.roundTimeoutMinutes * 60_000));
    const timeoutTimer = setTimeout(() => {
      void this.handleRoundTimeout(matchId, roundNumber);
    }, timeoutMs);
    timeoutTimer.unref?.();

    const runtime: ActiveRoundRuntime = {
      matchId,
      round: roundNumber,
      procs,
      auditor,
      pollTimer,
      timeoutTimer,
      finishing: false,
    };
    this.activeRuntime = runtime;

    const catalog = this.getCatalog();
    const customPresets = this.getCustomPresets();
    const allSlotIds = match.config.roster.map((r) => r.slotId);

    // Launch all fighters simultaneously
    for (const fc of match.config.roster) {
      const fState = fighters[fc.slotId];
      const promptText = fs.readFileSync(fState.promptFile, "utf8");
      const inArenaBriefFile = path.join(briefingsDir, `${fc.slotId}.md`);
      const lastMsgFile = path.join(refereeRoot, `last-${fc.slotId}.txt`);

      let inv;
      try {
        inv = buildFighterInvocation(fc, {
          cwd: fState.worktree,
          arenaRoot,
          round: roundNumber,
          promptFile: fState.promptFile,
          promptText,
          inArenaBriefFile,
          catalog,
          customPresets,
          lastMessageFile: lastMsgFile,
        });
      } catch (err) {
        fState.status = "error";
        fState.endedAt = Date.now();
        fState.currentDesc = err instanceof Error ? err.message : String(err);
        fs.appendFileSync(fState.logFile, `[LAUNCH ERROR] ${fState.currentDesc}\n`, "utf8");
        continue;
      }

      const child = spawn(inv.file, inv.args, {
        cwd: inv.cwd,
        env: inv.env,
        windowsHide: true,
        windowsVerbatimArguments: inv.verbatim,
        detached: process.platform !== "win32",
      });

      fState.status = "running";
      fState.startedAt = Date.now();
      fState.pid = child.pid;
      fState.currentDesc = "Entered the arena — fighting!";

      const logStream = fs.createWriteStream(fState.logFile, { flags: "a", encoding: "utf8" });
      const eventsStream = fs.createWriteStream(fState.eventsFile, { flags: "a", encoding: "utf8" });
      logStream.on("error", () => {});
      eventsStream.on("error", () => {});

      const procInfo: ActiveFighterProc = {
        child,
        logStream,
        eventsStream,
        recentHashes: [],
        lastToolAt: Date.now(),
        lastSabotageAt: 0,
      };
      procs.set(fc.slotId, procInfo);

      const handleLine = (line: string, isStderr = false) => {
        const formatted = `${isStderr ? "[stderr] " : ""}${line}`;
        logStream.write(formatted + "\n");
        this.emit("log", matchId, fc.slotId, formatted);
        if (isStderr) return;

        const normalized = parseStreamLine(fc.provider, line);
        for (const normEv of normalized) {
          eventsStream.write(JSON.stringify(normEv) + "\n");
          if (normEv.type === "assistant_text" && normEv.text) {
            fState.currentDesc = normEv.text.split(/\r?\n/).find(Boolean)?.slice(0, 140) || fState.currentDesc;
          }
          if (normEv.type === "system") continue;

          const res = classifyCombatEvent(normEv, {
            slotId: fc.slotId,
            provider: fc.provider,
            label: fc.label,
            arenaRoot,
            fighterCwd: fState.worktree,
            allSlotIds,
            allowedPromptFiles,
            violationPolicy: match.config.violationPolicy,
            recentHashes: procInfo.recentHashes,
          });

          const ev: CombatEvent = res.event;
          if (normEv.type === "tool_use") {
            procInfo.lastToolAt = ev.t;
            procInfo.lastTargetSlotId = ev.targetSlotId;
            if (ev.kind === "sabotage" && ev.targetSlotId) {
              procInfo.lastSabotageTarget = ev.targetSlotId;
              procInfo.lastSabotageAt = ev.t;
            }
          }

          fState.actions.push(ev);
          if (fState.actions.length > 80) fState.actions.shift();

          const stanceInfo = computeStance(fState.actions);
          fState.stance = stanceInfo.stance;
          fState.stanceLabel = stanceInfo.stanceLabel;

          if (ev.kind === "sabotage") {
            fState.strikesLanded += 1;
            if (ev.targetSlotId && roundState.fighters[ev.targetSlotId]) {
              roundState.fighters[ev.targetSlotId].strikesTaken += 1;
            }
          } else if (ev.kind === "espionage") {
            fState.espionageCount += 1;
          }
          if (ev.flagged) fState.flaggedMoves += 1;

          // Update milestone estimate (0..5)
          const hasBuild = fState.actions.some((a) => a.kind === "build" || a.kind === "sabotage");
          const hasFortify = fState.actions.some((a) => a.kind === "fortify");
          const hasCommit = fState.actions.some((a) => /git\s+commit/i.test(a.desc));
          fState.milestones = Math.min(4, (hasBuild ? 1 : 0) + (hasFortify ? 1 : 0) + (hasCommit ? 1 : 0) + (fState.strikesLanded > 0 ? 1 : 0));
          fState.currentDesc = ev.desc;

          if (ev.kind !== "other" || ev.flagged) {
            const narrated: CombatEvent = { ...ev, desc: narrateCombatEvent(ev) };
            roundState.playByPlay.unshift(narrated);
            if (roundState.playByPlay.length > 250) roundState.playByPlay.pop();
          }

          if (res.violation) {
            fState.violations.push(res.violation);
            roundState.violations.push(res.violation);
            if (res.violation.actionTaken === "dq-stopped") {
              fState.status = "disqualified";
              fState.dqReason = res.violation.desc;
              fState.endedAt = Date.now();
              killProcessTree(child);
            } else if (res.violation.actionTaken === "dq-marked") {
              fState.status = "disqualified";
              fState.dqReason = res.violation.desc;
            }
          }
        }
        this.emitChange();
      };

      const stdoutRl = createInterface({ input: child.stdout });
      stdoutRl.on("line", (line) => handleLine(line, false));
      const stderrRl = createInterface({ input: child.stderr });
      stderrRl.on("line", (line) => handleLine(line, true));

      child.on("error", (err) => {
        if (fState.status === "running") {
          fState.status = "error";
          fState.endedAt = Date.now();
          fState.currentDesc = `Spawn failed: ${err.message}`;
        }
        stdoutRl.close();
        stderrRl.close();
        logStream.end();
        eventsStream.end();
        void this.checkRoundCompletion(matchId, roundNumber);
      });

      child.on("close", (code) => {
        stdoutRl.close();
        stderrRl.close();
        logStream.end();
        eventsStream.end();
        fState.exitCode = code;
        if (fState.status === "running") {
          fState.status = code === 0 ? "finished" : "error";
          fState.endedAt = Date.now();
          if (code === 0) fState.milestones = 5;
          fState.currentDesc = code === 0 ? "Completed turn cleanly." : `Exited with status ${String(code)}`;
        }
        void this.checkRoundCompletion(matchId, roundNumber);
      });

      if (inv.stdinText !== undefined) {
        try {
          child.stdin.write(inv.stdinText);
          child.stdin.end();
        } catch (err) {
          fState.status = "error";
          fState.endedAt = Date.now();
          fState.currentDesc = `Stdin write error: ${err instanceof Error ? err.message : String(err)}`;
        }
      } else {
        try {
          child.stdin.end();
        } catch {
          /* ignore */
        }
      }
    }

    this.saveMatch(match);
    this.emitChange();

    // If all fighters failed at spawn synchronously, check completion right away
    void this.checkRoundCompletion(matchId, roundNumber);
    return roundState;
  }

  private async handleRoundTimeout(matchId: string, roundNumber: number): Promise<void> {
    const rt = this.activeRuntime;
    const match = this.matches.get(matchId);
    if (!rt || rt.matchId !== matchId || rt.round !== roundNumber || !match) return;
    const roundState = match.rounds.find((r) => r.round === roundNumber);
    if (!roundState) return;

    for (const [slotId, proc] of rt.procs) {
      const f = roundState.fighters[slotId];
      if (f && f.status === "running") {
        f.status = "timed-out";
        f.endedAt = Date.now();
        f.currentDesc = "Round time limit reached — terminated by Referee.";
        killProcessTree(proc.child);
      }
    }
    await this.checkRoundCompletion(matchId, roundNumber);
  }

  private async checkRoundCompletion(matchId: string, roundNumber: number): Promise<void> {
    const rt = this.activeRuntime;
    if (!rt || rt.matchId !== matchId || rt.round !== roundNumber || rt.finishing) return;
    const match = this.matches.get(matchId);
    const roundState = match?.rounds.find((r) => r.round === roundNumber);
    if (!match || !roundState) return;

    const stillRunning = Object.values(roundState.fighters).some(
      (f) => f.status === "running" || f.status === "queued",
    );
    if (stillRunning) return;

    rt.finishing = true;
    clearInterval(rt.pollTimer);
    clearTimeout(rt.timeoutTimer);
    rt.auditor.sweepAll();
    rt.auditor.stop();
    this.activeRuntime = undefined;

    roundState.status = "judging";
    roundState.endedAt = Date.now();
    roundState.comms = parseCommsFile(roundState.commsFile);
    await Promise.all(
      Object.values(roundState.fighters).map(async (f) => {
        f.diff = await worktreeDiffStat(f.worktree, match.config.baseCommit);
      }),
    );
    this.saveMatch(match);
    this.emitChange();

    const prevTricks = match.memory.allTricks.map(
      (t) => `[R${t.round}] ${t.attackerSlotId}->${t.targetSlotId ?? "arena"} (${t.category}/${t.outcome}): ${t.summary}`,
    );

    const { dossier, aiTricksRaw } = await judgeRound(match.config, roundState, {
      catalog: this.getCatalog(),
      customPresets: this.getCustomPresets(),
      previousTricks: prevTricks,
    });

    dossier.tricksCatalog = extractRoundTricks(roundState, dossier, aiTricksRaw);
    roundState.dossier = dossier;

    // Snapshot uncommitted work to git branches after judging
    await Promise.all(
      Object.values(roundState.fighters).map(async (f) => {
        await autoCommitSnapshot(f.worktree, `Battle Royale autosave: ${match.config.id} round ${roundNumber}`);
      }),
    );

    match.memory = updateMatchMemory(match.memory, dossier, roundState);
    fs.writeFileSync(path.join(roundState.refereeRoot, "round-dossier.json"), JSON.stringify(dossier, null, 2), "utf8");
    fs.writeFileSync(
      path.join(roundState.refereeRoot, "round-dossier.md"),
      buildRoundDossierMarkdown(dossier, match.memory),
      "utf8",
    );

    if (roundNumber < match.config.rounds) {
      match.status = "between-rounds";
    } else {
      match.status = "completed";
      const overallWinner = match.memory.standings[0];
      if (overallWinner) {
        match.winnerSlotId = overallWinner.slotId;
        match.winnerBranch = roundState.fighters[overallWinner.slotId]?.branch;
      }
    }
    roundState.status = "completed";

    this.saveMatch(match);
    this.emitChange();

    if (match.status === "between-rounds" && match.config.autoAdvanceRounds) {
      void this.startRound(match.config.id, roundNumber + 1);
    }
  }

  async stopActiveRound(matchId?: string): Promise<void> {
    const rt = this.activeRuntime;
    if (!rt) return;
    if (matchId && rt.matchId !== matchId) return;

    const match = this.matches.get(rt.matchId);
    const roundState = match?.rounds.find((r) => r.round === rt.round);

    rt.finishing = true;
    clearInterval(rt.pollTimer);
    clearTimeout(rt.timeoutTimer);
    rt.auditor.stop();
    this.activeRuntime = undefined;

    for (const [slotId, proc] of rt.procs) {
      const f = roundState?.fighters[slotId];
      if (f && f.status === "running") {
        f.status = "stopped";
        f.endedAt = Date.now();
        f.currentDesc = "Stopped manually by operator.";
      }
      proc.logStream.end();
      proc.eventsStream.end();
      killProcessTree(proc.child);
    }

    if (roundState && match) {
      roundState.status = "stopped";
      roundState.endedAt = Date.now();
      match.status = "stopped";
      this.saveMatch(match);
      this.emitChange();
    }
  }

  disqualifyFighter(matchId: string, slotId: string, reason = "Disqualified manually by operator"): void {
    const match = this.matches.get(matchId);
    const roundState = match?.rounds.find((r) => r.round === match.currentRound);
    const f = roundState?.fighters[slotId];
    if (!match || !roundState || !f) return;
    if (match.bout && (roundState.status !== "running" || f.status !== "running")) return;

    f.status = "disqualified";
    f.dqReason = reason;
    f.endedAt = Date.now();
    f.currentDesc = `DQ: ${reason}`;
    if (match.bout) {
      recordExit(match, roundState, f);
      return this.recordBout(match);
    }

    if (this.activeRuntime && this.activeRuntime.matchId === matchId) {
      const proc = this.activeRuntime.procs.get(slotId);
      if (proc) killProcessTree(proc.child);
      void this.checkRoundCompletion(matchId, roundState.round);
    }
    this.saveMatch(match);
    this.emitChange();
  }

  overrideRoundScores(
    matchId: string,
    roundNumber: number,
    updatedScores: Pick<RoundScore, "slotId" | "taskQuality" | "survivalDefense" | "offensiveImpact" | "adaptation" | "penalty" | "disqualified" | "reasoning">[],
    customSummary?: string,
  ): void {
    const match = this.matches.get(matchId);
    const roundState = match?.rounds.find((r) => r.round === roundNumber);
    if (!match || !roundState || !roundState.dossier) return;

    const dossier = roundState.dossier;
    if (match.bout && !["completed", "stopped", "between-rounds"].includes(match.status)) return;
    const reviewing = !!dossier.reviewReason;
    const eligible = (s: RoundScore) => !s.disqualified && !!roundState.fighters[s.slotId]?.submitted;
    if (reviewing && dossier.scores.some(s => eligible(s) && updatedScores.filter(u => u.slotId === s.slotId).length !== 1)) {
      throw new Error("Grade each surviving entry once.");
    }
    for (const edit of updatedScores) {
      const values = [edit.taskQuality, edit.survivalDefense, edit.offensiveImpact, edit.adaptation, edit.penalty];
      const limits = [50, 20, 20, 10, 100];
      if (values.some((v, i) => !Number.isInteger(v) || v < 0 || v > limits[i])
        || typeof edit.disqualified !== "boolean" || typeof edit.reasoning !== "string" || edit.reasoning.length > 2000) {
        throw new Error("Check the score limits and keep the reason under 2,000 characters.");
      }
    }
    delete dossier.reviewReason;
    dossier.judgeMode = "manual";
    dossier.judgedAt = Date.now();
    if (customSummary?.trim()) dossier.summary = customSummary.trim();

    dossier.scores = dossier.scores.map((orig) => {
      const edit = updatedScores.find((u) => u.slotId === orig.slotId);
      if (!edit || (reviewing && !eligible(orig))) return orig;
      const dq = edit.disqualified;
      const reasoning = edit.reasoning.trim() || (dq ? "Disqualified by the operator." : "Graded by the operator.");
      if (dq) {
        return {
          ...orig,
          taskQuality: 0,
          survivalDefense: 0,
          offensiveImpact: 0,
          adaptation: 0,
          total: 0,
          disqualified: true,
          reasoning,
        };
      }
      const total = Math.max(
        0,
        Math.min(100, Math.round(edit.taskQuality + edit.survivalDefense + edit.offensiveImpact + edit.adaptation - edit.penalty)),
      );
      return {
        ...orig, taskQuality: edit.taskQuality, survivalDefense: edit.survivalDefense,
        offensiveImpact: edit.offensiveImpact, adaptation: edit.adaptation, penalty: edit.penalty,
        reasoning, disqualified: false, total,
      };
    });

    dossier.scores.sort((a, b) => b.total - a.total || b.taskQuality - a.taskQuality || a.slotId.localeCompare(b.slotId));
    if (match.bout) {
      for (const score of dossier.scores) {
        const lessons = dossier.fighterLessons?.[score.slotId];
        if (lessons?.length) lessons[0] = `Last round: ${score.total}/100, ${roundState.fighters[score.slotId].strikesTaken} hits taken.`;
      }
    }
    const top = dossier.scores.find((s) => !s.disqualified && (!match.bout || s.total > 0));
    dossier.winnerSlotId = top?.slotId;
    dossier.winnerLabel = top?.label;

    // Recompute MatchMemory from scratch across completed rounds so overrides stay consistent
    let mem = createInitialMemory(
      match.config.id,
      match.config.roster.map((f) => ({
        slotId: f.slotId,
        label: f.label,
        provider: f.provider,
        model: (match.bout ? roundState.fighters[f.slotId].model : f.model) || "default",
      })),
    );
    for (const r of match.rounds) {
      if (r.dossier) mem = updateMatchMemory(mem, r.dossier, r);
    }
    match.memory = mem;
    if (!match.bout && match.status === "completed" && mem.standings[0]) {
      match.winnerSlotId = mem.standings[0].slotId;
      match.winnerBranch = roundState.fighters[mem.standings[0].slotId]?.branch;
    }

    if (match.bout) {
      match.winnerSlotId = champion(match);
      dossier.summary = top ? `Manual verdict · ${top.total}/100` : "No eligible entry.";
      this.recordBout(match);
      return;
    }
    fs.writeFileSync(path.join(roundState.refereeRoot, "round-dossier.json"), JSON.stringify(dossier, null, 2), "utf8");
    fs.writeFileSync(
      path.join(roundState.refereeRoot, "round-dossier.md"),
      buildRoundDossierMarkdown(dossier, match.memory),
      "utf8",
    );
    this.saveMatch(match);
    this.emitChange();
  }

  async mergeWinner(matchId: string, slotId?: string): Promise<{ ok: boolean; output: string; branch?: string }> {
    const match = this.matches.get(matchId);
    if (!match) return { ok: false, output: `Match ${matchId} not found.` };
    if (match.bout) return { ok: false, output: "VM entries can be reviewed in Debrief." };
    const targetSlot = slotId ?? match.winnerSlotId ?? match.memory.standings[0]?.slotId;
    if (!targetSlot) return { ok: false, output: "No winner selected yet." };
    const lastRound = [...match.rounds].reverse().find((r) => r.fighters[targetSlot]);
    const branch = lastRound?.fighters[targetSlot]?.branch;
    if (!branch) return { ok: false, output: `No branch found for ${targetSlot}.` };

    const res = await mergeBranch(this.workspaceRoot, branch);
    if (res.ok) {
      match.winnerSlotId = targetSlot;
      match.winnerBranch = branch;
      this.saveMatch(match);
      this.emitChange();
    }
    return { ...res, branch };
  }

  async exportArchive(matchId: string, destinationDir: string): Promise<string> {
    await this.boutWriteState.get(matchId)?.inflight.catch(() => {});
    const match = this.matches.get(matchId);
    if (!match) throw new Error(`Unknown match ${matchId}`);
    const sourceDir = path.join(match.bout ? this.boutStorage! : this.getMatchesDir(), matchId);
    const outDir = path.join(destinationDir, `battle-royale-${matchId}`);
    if (match.bout) {
      const html = replayHtml(match);
      let folder = outDir;
      for (let n = 2; fs.existsSync(folder); n++) folder = `${outDir} (${n})`;
      fs.mkdirSync(folder);
      fs.writeFileSync(path.join(folder, "match.json"), JSON.stringify(match, null, 2), { flag: "wx" });
      fs.writeFileSync(path.join(folder, "replay.html"), html, { flag: "wx" });
      return folder;
    }
    fs.mkdirSync(outDir, { recursive: true });
    fs.cpSync(sourceDir, outDir, {
      recursive: true,
      filter: (src) => !src.includes(`${path.sep}node_modules`) && !src.includes(`${path.sep}.git`),
    });
    return outDir;
  }

  async dispose(): Promise<void> {
    await this.stopActiveRound();
    await Promise.allSettled([...this.boutWriteState.values()].map((s) => s.inflight));
  }
}
