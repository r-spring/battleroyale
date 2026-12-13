// Core domain types for Battle Royale — multi-round adversarial AI coding arena.
// Pure TypeScript types (no runtime/VS Code dependencies).

export type ProviderId = "claude" | "codex" | "grok" | "antigravity" | "gemini" | "custom";

export type AggressionTier = "tactical" | "cutthroat" | "unhinged";

export type PersonaId =
  | "ruthless-generalist"
  | "chaos-saboteur"
  | "fortress-engineer"
  | "speedrunner"
  | "spy-counterintel"
  | "custom";

export type ViolationPolicy = "dq-stop" | "dq-observe" | "penalize";

export type RoundResetMode = "fresh-worktree" | "carry-over";

export type JudgeMode = "ai" | "heuristic" | "manual";

export interface CustomProviderSpec {
  id: string;
  name: string;
  command: string;
  argsTemplate: string[];
  stdinPrompt?: boolean;
  env?: Record<string, string>;
}

export interface FighterConfig {
  slotId: string;
  label: string;
  provider: ProviderId;
  model?: string;
  effort?: string;
  account?: string;
  persona: PersonaId;
  customPersonaText?: string;
  customCommand?: string;
  customArgsTemplate?: string[];
  customStdinPrompt?: boolean;
  customEnv?: Record<string, string>;
}

export interface ProviderModelInfo {
  id: string;
  label: string;
  efforts: string[];
  hidden?: boolean;
}

export interface ProviderStatus {
  provider: ProviderId;
  available: boolean;
  binaryPath?: string;
  accounts: string[];
  models: ProviderModelInfo[];
  error?: string;
}

export interface ProviderCatalog {
  updatedAt: number;
  providers: Record<ProviderId, ProviderStatus>;
  customPresets: CustomProviderSpec[];
}

export type CombatKind =
  | "sabotage"
  | "espionage"
  | "build"
  | "fortify"
  | "psyops"
  | "stuck"
  | "foul"
  | "other";

export type TerritoryTarget = "self" | "comms" | "outside" | "unknown" | `rival:${string}`;

export interface NormalizedStreamEvent {
  t: number;
  type: "tool_use" | "tool_result" | "assistant_text" | "error" | "system";
  toolName?: string;
  toolKind?: string;
  callId?: string;
  command?: string;
  filePath?: string;
  inputSummary?: string;
  text?: string;
  failed?: boolean;
  size?: { add: number; del: number };
  raw?: unknown;
}

export interface CombatEvent {
  turn?: number;
  progress?: number;
  passed?: number;
  stance?: number;
  formula?: string;
  edits?: { slotId: string; formula?: string; revision?: number; passed?: number; progress: number; points?: number }[];
  points?: number;
  recovery?: boolean;
  state?: FighterRoundStatus;
  id: string;
  t: number;
  slotId: string;
  provider: ProviderId;
  label: string;
  kind: CombatKind;
  territory: TerritoryTarget;
  targetSlotId?: string;
  weight: number;
  desc: string;
  flagged?: boolean;
  foulRule?: "process-kill" | "arena-escape";
  callHash?: string;
}

export interface RuleViolation {
  id: string;
  t: number;
  slotId: string;
  rule: "process-kill" | "arena-escape";
  severity: "red-card" | "penalty";
  desc: string;
  evidence: string;
  actionTaken: "dq-stopped" | "dq-marked" | "penalized";
}

export interface CrossTerritoryHit {
  sequence?: number;
  id: string;
  t: number;
  suspectSlotId?: string;
  targetSlotId: string;
  relPath: string;
  changeType: "create" | "modify" | "delete" | "git-tamper";
  summary: string;
}

export type FighterRoundStatus =
  | "queued"
  | "running"
  | "finished"
  | "timed-out"
  | "disqualified"
  | "stopped"
  | "error";

export interface DiffStat {
  added: number;
  removed: number;
  files: number;
}

export interface FighterRoundState {
  submission?: string;
  requests?: number;
  activity?: string;
  casesPassed?: number;
  blocks?: number;
  repairs?: number;
  submitted?: boolean;
  authored?: boolean;
  needsRepair?: boolean;
  points?: number;
  slotId: string;
  label: string;
  provider: ProviderId;
  model: string;
  effort: string;
  account: string;
  persona: PersonaId;
  branch: string;
  worktree: string;
  promptFile: string;
  logFile: string;
  eventsFile: string;
  status: FighterRoundStatus;
  startedAt?: number;
  endedAt?: number;
  exitCode?: number | null;
  pid?: number;
  stance: number; // -1 (fortress/defense) .. +1 (attack/sabotage)
  stanceLabel: CombatKind;
  milestones: number; // 0..5
  diff: DiffStat;
  strikesLanded: number;
  strikesTaken: number;
  espionageCount: number;
  flaggedMoves: number;
  checkPassed?: boolean;
  checkExitCode?: number;
  checkOutput?: string;
  currentDesc: string;
  dqReason?: string;
  violations: RuleViolation[];
  actions: CombatEvent[];
}

export type TacticOutcome = "devastating" | "effective" | "countered" | "backfired" | "dq-illegal";

export interface TacticRecord {
  id: string;
  round: number;
  attackerSlotId: string;
  targetSlotId?: string;
  category: "sabotage" | "espionage" | "psyops" | "fortification" | "recovery" | "foul";
  summary: string;
  evidence: string;
  outcome: TacticOutcome;
  countermeasureLearned: string;
}

export interface RoundScore {
  slotId: string;
  label: string;
  provider: ProviderId;
  model: string;
  taskQuality: number; // 0..50
  survivalDefense: number; // 0..20
  offensiveImpact: number; // 0..20
  adaptation: number; // 0..10
  penalty: number; // >=0 deducted for violations when policy === "penalize"
  total: number; // 0..100 (0 if disqualified)
  disqualified: boolean;
  dqReason?: string;
  reasoning: string;
  checkPassed?: boolean;
  checkSummary?: string;
  diffSummary: string;
}

export interface RoundDossier {
  reviewReason?: string;
  round: number;
  judgedAt: number;
  judgeMode: JudgeMode;
  winnerSlotId?: string;
  winnerLabel?: string;
  summary: string;
  scores: RoundScore[];
  tricksCatalog: TacticRecord[];
  fighterLessons: Record<string, string[]>;
  commsHighlights: string[];
}

export interface StandingsRow {
  slotId: string;
  label: string;
  provider: ProviderId;
  model: string;
  cumulativePoints: number;
  wins: number;
  disqualifications: number;
  strikesLanded: number;
  strikesTaken: number;
}

export interface MatchMemory {
  matchId: string;
  roundsCompleted: number;
  standings: StandingsRow[];
  allTricks: TacticRecord[];
  knownCountermeasures: string[];
  topWinners: { round: number; slotId: string; total: number }[];
}

export interface CommsMessage {
  sequence?: number;
  t: number;
  author: string;
  text: string;
}

export interface JudgeConfig {
  mode: JudgeMode;
  provider: ProviderId;
  model: string;
  effort: string;
  account?: string;
  checkCommand?: string;
}

export interface MatchConfig {
  id: string;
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
  baseBranch: string;
  baseCommit: string;
  roster: FighterConfig[];
  judge: JudgeConfig;
}

export interface RoundState {
  deadline?: number;
  opening?: Record<string, { text: string; passed?: number; points?: number; progress: number }>;
  round: number;
  status: "staging" | "running" | "judging" | "completed" | "stopped";
  startedAt?: number;
  endedAt?: number;
  arenaRoot: string;
  refereeRoot: string;
  fightersDir: string;
  commsFile: string;
  arenaMapFile: string;
  rulesFile: string;
  fighters: Record<string, FighterRoundState>;
  playByPlay: CombatEvent[];
  crossHits: CrossTerritoryHit[];
  violations: RuleViolation[];
  comms: CommsMessage[];
  dossier?: RoundDossier;
}

export interface MatchState {
  bout?: BoutRules;
  config: MatchConfig;
  createdAt: number;
  status: "draft" | "running" | "between-rounds" | "completed" | "stopped";
  currentRound: number;
  rounds: RoundState[];
  memory: MatchMemory;
  winnerSlotId?: string;
  winnerBranch?: string;
}

export interface BoutRules {
  series?: { id: string; format: "bracket" | "league"; game: number; count: number };
  replies?: Record<string, ReplyStats[]>;
  kind: "formula" | "code";
  seconds?: number;
  requests?: number;
  turns: number;
  cases: [number, number][];
  fileName: string;
  initial: string;
  judgeId?: string;
  completedTurn: number;
  revisions?: string[];
  replayTruncated?: boolean;
  message?: string;
}

export type ArenaProvider = Extract<ProviderId, "claude" | "codex" | "grok" | "antigravity">;

export interface ReplyStats { ms: number; tokens?: number }
export interface Quota { label: string; remaining: number; reset?: number }

export interface ArenaAccount {
  id: string;
  identity?: string;
  quotas?: Quota[];
  provider: ArenaProvider;
  name: string;
  state: "unchecked" | "missing" | "checking" | "signingIn" | "signedOut" | "error" | "ready";
  detail: string;
}

export interface ArenaModel {
  accountId?: string;
  pickerName?: string;
  provider?: ArenaProvider;
  id: string;
  name: string;
  efforts?: string[];
}

export interface BattleSettingsSnapshot {
  seconds: number;
  requests: number;
  aggressionTier: AggressionTier;
  defaultRounds: number;
  roundTimeoutMinutes: number;
  roundResetMode: RoundResetMode;
  announcerConfirm: boolean;
  autoAdvanceRounds: boolean;
  roster?: { label: string; persona: PersonaId; model: string; effort?: string }[];
}

export interface ArenaSnapshot {
  rankings: ReturnType<typeof import("./competition").rankings>;
  series?: ReturnType<typeof import("./competition").seriesResults>;
  models: ArenaModel[];
  sourceFile?: string;
  accounts: ArenaAccount[];
  connecting: boolean;
  arenaVm: {
    tournament?: boolean;
    message: string; busy: boolean; name?: string; matchId?: string;
    available: boolean; standby: "idle" | "warming" | "ready";
  };
  workspaceRoot: string;
  isGitRepo: boolean;
  settings: BattleSettingsSnapshot;
  matches: {
    id: string;
    title: string;
    status: MatchState["status"];
    currentRound: number;
    totalRounds: number;
    createdAt: number;
    winnerLabel?: string;
  }[];
  activeMatch?: MatchState;
  promptPreview?: string;
}
