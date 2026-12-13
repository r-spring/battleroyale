// Battle Royale VS Code Extension Host
// Hosts the arena UI, disposable VM lifecycle, model consent and replay storage.
import * as crypto from "crypto";
import * as fs from "fs";
import { tmpdir } from "os";
import * as path from "path";
import * as vscode from "vscode";
import { currentHead, git, isGitRepo, repoTopLevel } from "./git";
import { openLiveSeat, playGuestTurn, removeArenaVm, withDisposableVm } from "./disposableVm";
import { createBout, fighterBrief, playBout, requestBudget, stopBout, type BoutInput, type SourceEntry } from "./bout";
import { ModelGateway } from "./modelGateway";
import { rankings, runSchedule, seriesPlan, seriesResults, type Format, type Series } from "./competition";
import { CLIS, cliCommand, isProvider, runCli } from "./cliBridge";
import { BattleRoyaleOrchestrator } from "./tournament";
import type { ArenaProvider, ArenaSnapshot, MatchState } from "./types";
import { withoutActions } from "./liveView";
import { VmStandbyPool } from "./vmPool";
import { findProgram } from "./program";
import { arenaHtml } from "./webviewHtml";

const CONFIG_SECTION = "battleRoyale";
const VIEW_TYPE = "battleRoyale.arena";

class MatchTreeItem extends vscode.TreeItem {
  constructor(
    label: string,
    collapsibleState: vscode.TreeItemCollapsibleState,
    public readonly matchId?: string,
    public readonly roundNum?: number,
    public readonly slotId?: string,
  ) {
    super(label, collapsibleState);
  }
}

class BattleRoyaleSidebarProvider implements vscode.TreeDataProvider<MatchTreeItem> {
  private readonly emitter = new vscode.EventEmitter<MatchTreeItem | undefined | void>();
  readonly onDidChangeTreeData = this.emitter.event;
  private refreshTimer: NodeJS.Timeout | undefined;

  constructor(private readonly orchestrator: BattleRoyaleOrchestrator) {
    orchestrator.on("change", () => this.scheduleRefresh());
  }

  private scheduleRefresh(): void {
    if (this.refreshTimer) return;
    this.refreshTimer = setTimeout(() => {
      this.refreshTimer = undefined;
      this.emitter.fire();
    }, 250);
    this.refreshTimer.unref?.();
  }

  refresh(): void {
    if (this.refreshTimer) {
      clearTimeout(this.refreshTimer);
      this.refreshTimer = undefined;
    }
    this.emitter.fire();
  }

  dispose(): void {
    if (this.refreshTimer) clearTimeout(this.refreshTimer);
    this.emitter.dispose();
  }

  getTreeItem(element: MatchTreeItem): vscode.TreeItem {
    return element;
  }

  getChildren(element?: MatchTreeItem): MatchTreeItem[] {
    if (!element) {
      const matches = this.orchestrator.getAllMatches();
      if (!matches.length) {
        const empty = new MatchTreeItem("Set up your first match", vscode.TreeItemCollapsibleState.None);
        empty.iconPath = new vscode.ThemeIcon("add");
        empty.command = { command: "battleRoyale.newMatch", title: "New Match" };
        return [empty];
      }
      return matches.map((m) => {
        const item = new MatchTreeItem(
          `${m.config.title} (${m.status})`,
          vscode.TreeItemCollapsibleState.Expanded,
          m.config.id,
        );
        const pending = m.rounds.some(r => r.dossier?.reviewReason);
        item.description = `R${m.currentRound}/${m.config.rounds}${pending ? " · Needs grades" : ""}`;
        item.iconPath = new vscode.ThemeIcon(m.status === "running" ? "flame" : pending ? "edit" : m.status === "completed" ? "trophy" : "history");
        item.command = {
          command: "battleRoyale.openArena",
          title: "Open Match",
          arguments: [m.config.id],
        };
        return item;
      });
    }

    const match = element.matchId ? this.orchestrator.getMatch(element.matchId) : undefined;
    if (!match) return [];

    if (element.roundNum === undefined) {
      return match.rounds.map((r) => {
        const item = new MatchTreeItem(
          `Round ${r.round} (${r.status})`,
          vscode.TreeItemCollapsibleState.Collapsed,
          match.config.id,
          r.round,
        );
        if (r.dossier?.reviewReason) item.description = "Needs grades";
        else if (r.dossier?.winnerLabel) item.description = `Winner: ${r.dossier.winnerLabel}`;
        return item;
      });
    }

    const roundState = match.rounds.find((r) => r.round === element.roundNum);
    if (!roundState) return [];
    return Object.values(roundState.fighters).map((f) => {
      const item = new MatchTreeItem(
        `${f.label} [${f.status}]`,
        vscode.TreeItemCollapsibleState.None,
        match.config.id,
        roundState.round,
        f.slotId,
      );
      item.description = match.bout
        ? f.model + (f.effort ? ` · ${f.effort}` : "") + (f.casesPassed === undefined ? "" : ` · ${f.casesPassed}/${match.bout.cases.length} cases`)
        : `${f.provider}/${f.model} · +${f.diff.added}/-${f.diff.removed}`;
      item.iconPath = new vscode.ThemeIcon(
        f.status === "disqualified" ? "error" : f.status === "running" ? "pulse" : "check",
      );
      return item;
    });
  }
}

class BattleArenaController {
  private panel: vscode.WebviewPanel | undefined;
  private panelReady = false;
  private pendingView?: "setup" | "live" | "debrief";
  private readonly hasMultipass = !!findProgram("multipass");
  private readonly gateway: ModelGateway;
  private source?: SourceEntry;
  private readonly loginTerminals = new Set<vscode.Terminal>();
  private advance?: () => void;
  private liveId?: string;
  private readonly outputChannels = new Map<string, vscode.OutputChannel>();
  private stateVersion = 1;
  private lastPostedVersion = 0;
  private sentRevisions: { matchId: string; count: number } = { matchId: "", count: 0 };
  private snapshotTimer: NodeJS.Timeout | undefined;
  private isRepo = false;
  private vmTask?: Promise<void>;
  private seriesStop?: AbortController;
  private graded?: () => void;
  private standings?: ReturnType<typeof rankings>;
  private vmStop?: AbortController;
  private vmMessage = "";
  private readonly leaseKey = "battleRoyale.disposableVm";
  private readonly standbyKey = "battleRoyale.standbyVm";
  private readonly vmPool: VmStandbyPool;

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly workspaceRoot: string,
    private readonly orchestrator: BattleRoyaleOrchestrator,
  ) {
    this.gateway = new ModelGateway(context.workspaceState.get<string[]>("selectedCliAccounts", []));
    this.vmPool = new VmStandbyPool({
      assets: this.context.asAbsolutePath("vm"),
      readStandbyLease: () => this.context.workspaceState.get<string>(this.standbyKey),
      writeStandbyLease: name => this.context.workspaceState.update(this.standbyKey, name),
      isEnabled: () => vscode.workspace.getConfiguration(CONFIG_SECTION).get("warmVmPool", true),
      onStateChange: () => this.postSnapshot(true),
    });
    this.orchestrator.on("change", () => {
      this.stateVersion++;
      this.scheduleSnapshot();
    });
    this.orchestrator.on("log", (matchId: string, slotId: string, line: string) => {
      const key = `${matchId}:${slotId}`;
      const ch = this.outputChannels.get(key);
      if (ch) ch.appendLine(line);
    });
  }

  async initialize(): Promise<void> {
    await Promise.all([
      this.orchestrator.init(),
      this.vmPool.reapOrphan(),
    ]);
    const previous = this.context.workspaceState.get<string>(this.leaseKey);
    if (previous) this.vmMessage = `Previous VM ${previous} needs disposal before preparing another arena.`;
    this.stateVersion++;
  }

  private async refreshRepo(): Promise<void> {
    this.isRepo = !!vscode.workspace.workspaceFolders?.length && await isGitRepo(this.workspaceRoot)
      && await currentHead(this.workspaceRoot).then(head => !!head.commit, () => false);
  }

  syncWarmPool(): void {
    if (!vscode.workspace.getConfiguration(CONFIG_SECTION).get("warmVmPool", true)) {
      void this.vmPool.discard();
    } else if (this.panel && !this.vmTask && !this.context.workspaceState.get<string>(this.leaseKey)) {
      this.vmPool.warm();
    }
  }

  async refreshCatalog(accountId?: string, signIn = false): Promise<void> {
    if (this.vmTask || this.seriesStop) return;
    const targets = this.gateway.accounts.filter(a => accountId === undefined || a.id === accountId);
    await Promise.all(targets.map(a => this.gateway.refresh(a.id, () => this.postSnapshot(true),
      signIn ? home => this.login(a.provider, home) : undefined)));
  }

  private async saveAccounts() {
    this.postSnapshot(true);
    await this.context.workspaceState.update("selectedCliAccounts", this.gateway.accounts.map(a => a.id));
  }

  private async login(provider: ArenaProvider, home?: string): Promise<void> {
    const { name, login } = CLIS[provider];
    const args: string[] = [...login];
    if (provider === "claude" || provider === "codex") {
      const method = await vscode.window.showQuickPick(provider === "claude"
        ? ["Claude subscription", "Anthropic Console · API billing"]
        : ["ChatGPT subscription", "OpenAI API key · API billing"],
        { title: `Sign in to ${name}`, placeHolder: home ? "Sign in to this profile" : "Changes the active account for this CLI" });
      if (!method) return;
      if (provider === "claude") args.push(method.startsWith("Anthropic") ? "--console" : "--claudeai");
      else if (method.startsWith("OpenAI")) {
        const key = await vscode.window.showInputBox({
          title: "Sign in to Codex", prompt: "Codex will save this API key using its own credential storage.",
          password: true, ignoreFocusOut: true,
        });
        if (!key?.trim()) return;
        const result = await runCli("codex", ["login", "--with-api-key"], AbortSignal.timeout(30_000), key.trim() + "\n", undefined, false, home);
        if (result.code !== 0) throw new Error("Codex sign-in failed.");
        return;
      }
    }
    // An interactive, single-purpose terminal lets the CLI handle URLs and device codes.
    const cmd = cliCommand(provider, args, home);
    if (!cmd) throw new Error("CLI unavailable");
    const terminal = vscode.window.createTerminal({
      name: `Battle Royale · ${name} sign-in`, shellPath: cmd.file, shellArgs: cmd.verbatim ? cmd.args.join(" ") : cmd.args,
      cwd: tmpdir(), env: cmd.env, strictEnv: true, isTransient: true,
    });
    this.loginTerminals.add(terminal);
    await new Promise<void>(resolve => {
      const listener = vscode.window.onDidCloseTerminal(closed => {
        if (closed !== terminal) return;
        listener.dispose();
        this.loginTerminals.delete(terminal);
        resolve();
      });
      terminal.show();
    });
  }

  private async chooseSource(): Promise<void> {
    const choice = await vscode.window.showOpenDialog({
      defaultUri: vscode.Uri.file(this.workspaceRoot), canSelectMany: false, canSelectFiles: true,
      canSelectFolders: false, openLabel: "Use committed version",
    });
    if (!choice?.[0]) return;
    const relative = path.relative(this.workspaceRoot, choice[0].fsPath);
    if (path.isAbsolute(relative) || relative.split(path.sep).includes("..")) throw new Error("Choose a file in this workspace.");
    const root = await repoTopLevel(this.workspaceRoot);
    const file = path.relative(root, choice[0].fsPath).split(path.sep).join("/");
    const { commit } = await currentHead(root);
    const row = await git(root, ["--literal-pathspecs", "ls-tree", "-l", commit, "--", file]);
    const blob = /^100(?:644|755) blob ([a-f0-9]+)\s+(\d+)\t/.exec(row);
    if (!blob || Number(blob[2]) > 8192) throw new Error("Choose a regular committed text file up to 8 KiB.");
    const text = await git(root, ["cat-file", "blob", blob[1]], { preserveWhitespace: true });
    if (text.includes("\0") || text.includes("\uFFFD")) throw new Error("Choose a UTF-8 text file.");
    this.source = { file, commit, text };
    this.postSnapshot(true);
  }

  private selectMatch(matchId: string): void {
    const match = this.orchestrator.getMatch(matchId);
    if (!match) return;
    this.orchestrator.setActiveMatch(matchId);
    this.pendingView = matchId === this.liveId || match.status === "running" ? "live" : "debrief";
  }

  open(matchId?: string, revealColumn = vscode.ViewColumn.One): void {
    if (matchId) this.selectMatch(matchId);
    else if (!this.pendingView && !this.panel && this.liveId) this.selectMatch(this.liveId);
    if (this.panel) {
      this.panel.reveal(revealColumn);
      this.postSnapshot(true);
      return;
    }

    const mediaDir = vscode.Uri.joinPath(this.context.extensionUri, "media");
    const panel = vscode.window.createWebviewPanel(VIEW_TYPE, "Battle Royale Arena", revealColumn, {
      enableScripts: true,
      retainContextWhenHidden: true,
      localResourceRoots: [mediaDir],
    });

    const nonce = crypto.randomBytes(16).toString("base64");
    const webview = panel.webview;
    webview.html = arenaHtml(webview.cspSource, nonce, {
      battleCss: webview.asWebviewUri(vscode.Uri.joinPath(mediaDir, "battle.css")).toString(),
      arenaCss: webview.asWebviewUri(vscode.Uri.joinPath(mediaDir, "arena.css")).toString(),
      exhibitionJs: webview.asWebviewUri(vscode.Uri.joinPath(mediaDir, "exhibition.js")).toString(),
      arenaJs: webview.asWebviewUri(vscode.Uri.joinPath(mediaDir, "arena.js")).toString(),
    });

    panel.onDidDispose(() => {
      if (this.panel === panel) {
        this.panel = undefined;
        this.panelReady = false;
        this.pendingView = undefined;
        this.lastPostedVersion = 0;
        this.sentRevisions = { matchId: "", count: 0 };
      }
    });

    webview.onDidReceiveMessage((msg: Record<string, unknown>) => {
      if (this.panel === panel) void this.handleMessage(msg);
    });

    this.panel = panel;
    this.sentRevisions = { matchId: "", count: 0 };
    this.postSnapshot(true);
    if (!this.vmTask && !this.context.workspaceState.get<string>(this.leaseKey)) {
      this.vmPool.warm();
    }
  }

  showSetup(): void {
    this.pendingView = "setup";
    this.open();
  }

  private scheduleSnapshot(): void {
    if (this.snapshotTimer) return;
    this.snapshotTimer = setTimeout(() => {
      this.snapshotTimer = undefined;
      this.postSnapshot(false);
    }, 250);
    this.snapshotTimer.unref?.();
  }

  postSnapshot(force = false): void {
    if (!this.panel || !this.panelReady) return;
    if (force) this.stateVersion++;
    if (!force && this.stateVersion === this.lastPostedVersion) return;
    const cfg = vscode.workspace.getConfiguration(CONFIG_SECTION);
    const allMatches = this.orchestrator.getAllMatches();
    const rawMatch = this.orchestrator.getMatch();
    let activeMatch = rawMatch;
    let revisionsDelta: { matchId: string; start: number; items: string[] } | undefined;
    if (rawMatch?.bout?.revisions) {
      const revs = rawMatch.bout.revisions;
      if (this.sentRevisions.matchId === rawMatch.config.id && this.sentRevisions.count <= revs.length) {
        const start = this.sentRevisions.count;
        revisionsDelta = { matchId: rawMatch.config.id, start, items: start < revs.length ? revs.slice(start) : [] };
        // Omit the already-transmitted append-only revision array (up to 4 MiB) from IPC.
        const { revisions: _omitted, ...boutWithoutRevs } = rawMatch.bout;
        activeMatch = { ...rawMatch, bout: boutWithoutRevs };
        this.sentRevisions.count = revs.length;
      } else {
        this.sentRevisions = { matchId: rawMatch.config.id, count: revs.length };
      }
    } else if (this.sentRevisions.matchId) {
      this.sentRevisions = { matchId: "", count: 0 };
    }
    if (activeMatch?.bout) activeMatch = withoutActions(activeMatch);
    const snap: ArenaSnapshot = {
      workspaceRoot: this.workspaceRoot,
      arenaVm: {
        message: this.vmMessage,
        available: this.hasMultipass,
        standby: this.vmPool.state,
        busy: !!this.vmTask || !!this.seriesStop,
        tournament: !!this.seriesStop,
        name: this.context.workspaceState.get<string>(this.leaseKey),
        matchId: this.liveId,
      },
      isGitRepo: this.isRepo,
      models: this.gateway.catalog(),
      sourceFile: this.source ? `${this.source.file} · ${this.source.commit.slice(0, 8)}` : undefined,
      accounts: this.gateway.accounts,
      rankings: this.standings ??= rankings(allMatches),
      series: activeMatch?.bout?.series ? seriesResults(allMatches, activeMatch.bout.series) : undefined,
      connecting: this.gateway.connecting,
      settings: {
        aggressionTier: cfg.get("aggressionTier", "unhinged"),
        seconds: cfg.get("roundSeconds", 90),
        requests: cfg.get("requestsPerFighter", 8),
        defaultRounds: cfg.get("defaultRounds", 3),
        roundTimeoutMinutes: cfg.get("roundTimeoutMinutes", 15),
        roundResetMode: cfg.get("roundResetMode", "fresh-worktree"),
        announcerConfirm: cfg.get("announcerConfirm", true),
        autoAdvanceRounds: cfg.get("autoAdvanceRounds", true),
        roster: this.context.workspaceState.get<BoutInput["roster"]>("battleRoyale.boutRoster"),
      },
      matches: allMatches.map((m) => ({
        id: m.config.id,
        title: m.config.title,
        status: m.status,
        currentRound: m.currentRound,
        totalRounds: m.config.rounds,
        createdAt: m.createdAt,
        winnerLabel: m.memory.standings.find(s => s.slotId === m.winnerSlotId)?.label,
      })),
      activeMatch,
    };

    this.lastPostedVersion = this.stateVersion;
    void this.panel.webview.postMessage({ type: "snapshot", snapshot: snap, revisionsDelta, view: this.pendingView });
    this.pendingView = undefined;
  }

  private async handleMessage(msg: Record<string, unknown>): Promise<void> {
    const type = typeof msg.type === "string" ? msg.type : "";
    try {
      if (type === "ready") {
        this.panelReady = true;
        this.sentRevisions = { matchId: "", count: 0 };
        this.postSnapshot(true);
        const previous = this.isRepo;
        await this.refreshRepo();
        if (previous !== this.isRepo) this.postSnapshot(true);
        return;
      }

      if (type === "openSettings") {
        await vscode.commands.executeCommand("workbench.action.openSettings", CONFIG_SECTION);
        return;
      }

      if (type === "refreshCatalog") {
        if (msg.accountId === undefined || typeof msg.accountId === "string") await this.refreshCatalog(msg.accountId);
        return;
      }

      if ((type === "removeAccount" || type === "signOut") && typeof msg.accountId === "string") {
        const account = this.gateway.accounts.find(a => a.id === msg.accountId);
        if (!account || this.vmTask || this.seriesStop || this.gateway.connecting) return;
        if (type === "removeAccount") {
          this.gateway.remove(account.id);
          await this.saveAccounts();
        } else {
          const answer = await vscode.window.showWarningMessage("Sign out of " + account.name + "?",
            { modal: true, detail: "This signs out the CLI profile in other apps too. To hide it only in this workspace, use Remove." }, "Sign out");
          if (answer === "Sign out" && !this.vmTask && !this.seriesStop && this.gateway.accounts.includes(account))
            await this.gateway.refresh(account.id, () => this.postSnapshot(true), undefined, true);
        }
        return;
      }

      if (type === "addAccount" && !this.vmTask && !this.seriesStop && !this.gateway.connecting) {
        const choice = await vscode.window.showQuickPick([
          ...this.gateway.available().map(a => ({ provider: a.provider, id: a.id, label: a.name,
            description: a.id === a.provider ? "Active CLI account" : "Existing profile" })),
          ...(["claude", "codex", "grok"] as const).map(provider => ({
            provider, id: "", label: CLIS[provider].name, description: "Create a separate profile" })),
        ], { title: "Add account", placeHolder: "Choose a CLI account or create a profile" });
        if (!choice || !isProvider(choice.provider)) return;
        if (this.vmTask || this.seriesStop || this.gateway.connecting) return;
        if (choice.id) {
          this.gateway.add(choice.id);
          await this.saveAccounts();
          await this.refreshCatalog(choice.id);
          return;
        }
        if (!cliCommand(choice.provider, [])) throw new Error("Install the selected CLI first.");
        const label = await vscode.window.showInputBox({
          title: "Name the " + choice.label + " profile", prompt: "A separate CLI folder will be created for this login.",
          placeHolder: "Work", validateInput: name => /^[a-zA-Z0-9][\w -]{0,31}$/.test(name.trim()) ? undefined : "Use 1–32 letters, digits, spaces, hyphens or underscores. Start with a letter or digit.",
        });
        if (label && !this.vmTask && !this.seriesStop && !this.gateway.connecting) {
          const id = this.gateway.addProfile(choice.provider, label.trim());
          await this.saveAccounts();
          await this.refreshCatalog(id, true);
        }
        return;
      }

      if (type === "signIn" && typeof msg.accountId === "string") {
        await this.refreshCatalog(msg.accountId, true);
        return;
      }

      if (type === "selectMatch" && typeof msg.matchId === "string") {
        this.selectMatch(msg.matchId);
        this.postSnapshot(true);
        return;
      }

      if (type === "openEntry" && typeof msg.matchId === "string" && typeof msg.slotId === "string") {
        const match = this.orchestrator.getMatch(msg.matchId);
        const round = match?.rounds.find(r => r.round === msg.round);
        const content = round?.fighters[msg.slotId]?.submission;
        if (match?.bout && round?.dossier && typeof content === "string") {
          // Never derive a host file path, language or command from an entry.
          const doc = await vscode.workspace.openTextDocument({ language: "plaintext", content });
          await vscode.window.showTextDocument(doc, { preview: false, viewColumn: vscode.ViewColumn.Beside });
        }
        return;
      }

      if (type === "prepareRematch" && typeof msg.matchId === "string" && !this.vmTask) {
        const previous = this.orchestrator.getMatch(msg.matchId);
        if (!previous?.bout) return;
        // Reuse the recorded starting text. Never take a path from a webview or
        // silently substitute a newer version of the file from the workspace.
        this.source = previous.bout.kind === "code" && previous.config.baseCommit
          ? { file: previous.bout.fileName, commit: previous.config.baseCommit, text: previous.bout.initial }
          : undefined;
        this.postSnapshot(true);
        void this.panel?.webview.postMessage({ type: "loadRematch", matchId: previous.config.id });
        return;
      }

      if (type === "chooseSource") {
        await this.chooseSource();
        return;
      }

      if (type === "clearSource") {
        this.source = undefined;
        this.postSnapshot(true);
        return;
      }

      if (type === "quickModels" && !this.vmTask && !this.seriesStop) {
        const picks = await vscode.window.showQuickPick(this.gateway.catalog().map(model => ({
          label: model.pickerName || model.name, id: model.id, name: model.name,
        })), { title: "Quick model battle · 1 of 2", canPickMany: true, placeHolder: "Choose 2–12 models" });
        if (!picks) return;
        if (picks.length < 2 || picks.length > 12) throw new Error("Choose 2–12 models.");
        const prompt = await vscode.window.showInputBox({
          title: "Quick model battle · 2 of 2", placeHolder: "Write a function that…",
          prompt: "One 90-second coding round. Up to three requests per fighter. You judge in Debrief.",
          validateInput: text => text.trim() && text.length <= 12000 ? undefined : "Describe the task in 1–12,000 characters.",
        });
        if (!prompt) return;
        await this.launch({
          title: "", kind: "code", userPrompt: prompt, examples: "", judgeId: "manual",
          rounds: 1, turns: 2, seconds: 90, requests: 3, roundTimeoutMinutes: 5, aggressionTier: "tactical",
          carryOver: false, autoAdvanceRounds: true, announcerConfirm: false,
          roster: picks.map((p, i) => ({ model: p.id, label: (i + 1) + ". " + p.name.slice(0, 27), persona: "ruthless-generalist" })),
        }, false, undefined, true);
        return;
      }

      if (type === "startSeries" && (msg.format === "league" || msg.format === "bracket") && msg.config && typeof msg.config === "object") {
        await this.runSeries(msg.config as BoutInput, msg.format);
        return;
      }

      if ((type === "startMatch" || type === "prepareVm") && msg.config && typeof msg.config === "object") {
        await this.launch(msg.config as BoutInput, type === "prepareVm");
        return;
      }

      if (type === "closeVm" || type === "stopRound") {
        if (type === "closeVm" || msg.matchId === this.liveId) await this.stopVm();
        return;
      }

      if (type === "nextRound" && msg.matchId === this.liveId) {
        this.advance?.();
        return;
      }

      if (type === "dqFighter" && typeof msg.matchId === "string" && typeof msg.slotId === "string") {
        if (msg.matchId === this.liveId) this.orchestrator.disqualifyFighter(msg.matchId, msg.slotId);
        return;
      }

      if (
        type === "overrideScores" &&
        typeof msg.matchId === "string" &&
        typeof msg.round === "number" &&
        Array.isArray(msg.scores)
      ) {
        this.orchestrator.overrideRoundScores(msg.matchId, msg.round, msg.scores);
        this.standings = undefined;
        this.graded?.();
        return;
      }

      if (type === "mergeWinner" && typeof msg.matchId === "string") {
        const res = await this.orchestrator.mergeWinner(msg.matchId);
        if (res.ok) {
          void vscode.window.showInformationMessage(`Battle Royale merged winner branch ${res.branch}: ${res.output}`);
        } else {
          void vscode.window.showErrorMessage(`Merge failed: ${res.output}`);
        }
        return;
      }

      if (type === "exportArchive" && typeof msg.matchId === "string") {
        const picked = await vscode.window.showOpenDialog({
          canSelectFolders: true,
          canSelectFiles: false,
          canSelectMany: false,
          openLabel: "Export Battle Royale Archive Here",
        });
        if (picked?.[0]) {
          const outDir = await this.orchestrator.exportArchive(msg.matchId, picked[0].fsPath);
          void vscode.window.showInformationMessage(`Exported Battle Royale archive to ${outDir}`);
        }
        return;
      }

      if (type === "inspectLog" && typeof msg.matchId === "string" && typeof msg.slotId === "string") {
        const match = this.orchestrator.getMatch(msg.matchId);
        const r = match?.rounds.find((x) => x.round === match.currentRound);
        const f = r?.fighters[msg.slotId];
        if (!f) return;
        const key = `${msg.matchId}:${msg.slotId}`;
        let ch = this.outputChannels.get(key);
        if (!ch) {
          ch = vscode.window.createOutputChannel(`Battle Royale: ${f.label} (${msg.slotId})`);
          this.outputChannels.set(key, ch);
          if (fs.existsSync(f.logFile)) {
            ch.append(fs.readFileSync(f.logFile, "utf8"));
          }
        }
        ch.show(true);
        return;
      }

      if (type === "openWorktree" && typeof msg.path === "string") {
        await vscode.commands.executeCommand("revealFileInOS", vscode.Uri.file(msg.path));
        return;
      }

      if (type === "viewPrompt" && typeof msg.path === "string") {
        const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(msg.path));
        await vscode.window.showTextDocument(doc, { preview: true });
        return;
      }

      if (type === "previewPrompt" && msg.config && typeof msg.config === "object") {
        const match = createBout(msg.config as BoutInput, this.gateway.catalog(), this.source);
        const seat = Number(msg.seat);
        if (!match.config.roster[seat - 1]) return;
        void this.panel?.webview.postMessage({ type: "promptPreview", text: fighterBrief(match, seat) });
        return;
      }

      if (type === "saveAggression" && (msg.value === "unhinged" || msg.value === "cutthroat" || msg.value === "tactical")) {
        await vscode.workspace.getConfiguration(CONFIG_SECTION).update("aggressionTier", msg.value, vscode.ConfigurationTarget.Global);
        this.postSnapshot(true);
        return;
      }

      if (type === "saveDefaults" && msg.config && typeof msg.config === "object") {
        const cfg = msg.config as BoutInput;
        const roster = cfg.roster.map(({ label, model, persona, effort }) => ({ label, model, persona, effort }));
        await this.context.workspaceState.update("battleRoyale.boutRoster", roster);
        void vscode.window.showInformationMessage("Saved this roster for the workspace.");
      }
    } catch (err) {
      const text = err instanceof Error ? err.message : String(err);
      void this.panel?.webview.postMessage({ type: "error", action: type, text });
      void vscode.window.showErrorMessage(`Battle Royale: ${text}`);
    }
  }

  private async runSeries(config: BoutInput, format: Format): Promise<void> {
    if (!this.hasMultipass) throw new Error("Install Multipass on the extension host and restart VS Code.");
    if (this.seriesStop || this.vmTask || this.gateway.connecting || this.context.workspaceState.get(this.leaseKey))
      throw new Error("Finish account setup and close the active arena first.");
    const source = this.source;
    const full = createBout(config, this.gateway.catalog(), source);
    const { games, budget } = seriesPlan(full, format);
    const title = format === "league" ? "Round robin" : "Knockout";
    const stop = this.seriesStop = new AbortController();
    this.vmMessage = "Review the tournament in VS Code to continue…";
    this.postSnapshot(true);
    let game = 0;
    try {
      const names = new Set([...full.config.roster.map(f => f.model), full.bout!.judgeId]);
      const providers = this.gateway.catalog(true).filter(m => names.has(m.id)).map(m => m.name);
      const approved = await vscode.window.showInformationMessage(
        `${title} · ${games} matches · up to ${budget} CLI requests`,
        { modal: true, detail: [
          `${full.config.roster.map(f => f.label).join(", ")}. Each pair plays ${config.rounds} round(s) in a fresh VM. Matches start automatically.`,
          providers.length ? `${providers.join(", ")} will receive the task, examples, chat, entries${source && full.bout!.kind === "code" ? " and " + source.file + " at " + source.commit.slice(0, 8) : ""}. Keep active accounts unchanged. Provider usage may be billed.` : "",
          config.seconds ? "Fighters can run unattended commands in their VM workspaces, see their output and edit both public entries." : "",
        ].filter(Boolean).join("\n\n") }, "Start tournament");
      if (approved !== "Start tournament" || stop.signal.aborted) {
        this.vmMessage = "Tournament cancelled. Your setup is unchanged.";
        return;
      }
      await runSchedule(format, config.roster.length, async (left, right) => {
        stop.signal.throwIfAborted();
        const roster = [config.roster[left], config.roster[right]];
        const series = { format, id: full.config.id, game: ++game, count: games };
        const label = `${title} ${game}/${games} · ${roster.map(f => f.label).join(" vs ")}`;
        const result = await this.launch({ ...config, roster, title: label }, false, { series, source });
        stop.signal.throwIfAborted();
        if (!result || result.status !== "completed") throw new Error("Tournament stopped before the next match.");
        if (result.rounds.some(r => r.dossier?.reviewReason)) {
          this.vmMessage = "Tournament paused. Confirm outstanding grades in Debrief to continue.";
          this.pendingView = "debrief";
          this.orchestrator.setActiveMatch(result.config.id);
          this.postSnapshot(true);
          await new Promise<void>(resolve => {
            const finish = () => {
              this.graded = undefined;
              stop.signal.removeEventListener("abort", finish);
              resolve();
            };
            this.graded = () => { if (!result.rounds.some(r => r.dossier?.reviewReason)) finish(); };
            stop.signal.addEventListener("abort", finish, { once: true });
          });
          stop.signal.throwIfAborted();
        }
        const winner = result.config.roster.findIndex(f => f.slotId === result.winnerSlotId);
        return winner < 0 ? undefined : [left, right][winner];
      });
      this.vmMessage = `${title} complete · ${games} matches. See Debrief for results.`;
      this.pendingView = "debrief";
    } catch (error) {
      this.vmMessage = stop.signal.aborted ? "Tournament stopped." : "Tournament halted. " + (error as Error).message;
      if (!stop.signal.aborted) throw error;
    } finally {
      this.seriesStop = undefined;
      this.postSnapshot(true);
    }
  }

  private async launch(config: BoutInput, prepareOnly: boolean, fixture?: { series: Series; source?: SourceEntry }, quickModels = false): Promise<MatchState | undefined> {
    if (this.seriesStop && !fixture) throw new Error("Finish or stop the tournament first.");
    if (this.vmTask || this.context.workspaceState.get(this.leaseKey)) throw new Error("Close the current arena VM first.");
    if (!this.hasMultipass) throw new Error("Install Multipass on the extension host and restart VS Code.");
    if (prepareOnly && !this.isRepo) throw new Error("Open a Git repository to prepare its VM.");
    const match = prepareOnly ? undefined : createBout(config, this.gateway.catalog(), quickModels ? undefined : fixture ? fixture.source : this.source);
    if (match?.bout && fixture) match.bout.series = fixture.series;
    const stop = new AbortController();
    this.vmStop = stop;
    const status = (message: string) => {
      this.vmMessage = message;
      this.postSnapshot(true);
    };
    const task = Promise.resolve().then(async () => {
      if (!fixture && match && requestBudget(match)) {
        const models = new Set([...match.config.roster.map(f => f.model), match.bout!.judgeId]);
        const names = this.gateway.catalog(true).filter(m => models.has(m.id)).map(m => m.name).join(", ");
        const file = match.config.baseCommit ? ` and ${match.bout!.fileName} at ${match.config.baseCommit.slice(0, 8)}` : "";
        const approved = await vscode.window.showInformationMessage(
          `Allow up to ${requestBudget(match)} CLI requests this match?`,
          { modal: true, detail: `${names} will receive the task, examples, chat and entries${file}. ${match.bout!.seconds
            ? "Fighters run unattended commands in isolated VM workspaces and receive their own command output. They can edit every public entry. " : ""}Each CLI uses its active account. Keep it signed in during play. Provider usage may be billed.` },
          "Start match",
        );
        if (approved !== "Start match") {
          status("Match cancelled. Your setup is unchanged.");
          return;
        }
      }
      const head = prepareOnly ? await currentHead(this.workspaceRoot) : undefined;
      const minutes = config.roundTimeoutMinutes;
      if (stop.signal.aborted) return;
      status(this.vmPool.state === "warming"
        ? "Waiting for Ubuntu to start. The first download can take several minutes…"
        : "Preparing the arena…");
      await withDisposableVm({
        assets: this.context.asAbsolutePath("vm"), workspace: this.workspaceRoot,
        fighters: config.roster.length, minutes, commit: head?.commit, signal: stop.signal,
        standby: this.vmPool.state === "idle" ? undefined : this.vmPool,
        lease: name => this.context.workspaceState.update(this.leaseKey, name),
        status,
      }, async name => {
        const timeout = setTimeout(() => stop.abort(new Error("Match time limit reached.")), minutes * 60_000);
        try {
          if (!match) {
            status(`VM ${name} ready · commit ${head!.commit.slice(0, 8)} · ${config.roster.length} accounts · expires in ${minutes} min.`);
            await new Promise<void>(resolve => stop.signal.addEventListener("abort", () => resolve(), { once: true }));
            return;
          }
          this.liveId = match.config.id;
          if (fixture || quickModels) this.pendingView = "live";
          this.orchestrator.recordBout(match);
          status(`Arena ready · ${config.roster.length} fighters · ${minutes} min limit`);
          await playBout(match, {
            signal: stop.signal, publish: state => {
              if (state.status === "completed") this.standings = undefined;
              this.orchestrator.recordBout(state);
            },
            play: (packet, signal) => playGuestTurn(name, packet, signal),
            openSeat: (seat, signal) => openLiveSeat(name, seat, signal),
            ask: (...args) => this.gateway.ask(...args),
            nextRound: () => new Promise<void>((resolve, reject) => {
              const cancel = () => reject(stop.signal.reason);
              this.advance = () => {
                stop.signal.removeEventListener("abort", cancel);
                this.advance = undefined;
                resolve();
              };
              stop.signal.addEventListener("abort", cancel, { once: true });
            }),
          });
        } finally {
          clearTimeout(timeout);
          this.advance = undefined;
          if (!stop.signal.aborted) stop.abort();
        }
      });
    });
    this.vmTask = task;
    status(!fixture && match && requestBudget(match) ? "Review model use in VS Code to continue…" : "Preparing the arena…");
    try {
      await task;
      if (match?.status === "completed") this.vmMessage = "VM disposed. Replay and entries saved.";
      else if (!match || this.liveId || stop.signal.aborted) this.vmMessage = "Arena closed.";
      if (quickModels && match?.status === "completed") this.pendingView = "debrief";
    } catch (err) {
      const cancelled = stop.signal.aborted && (err === stop.signal.reason || (err instanceof Error && err.name === "AbortError"));
      const message = cancelled ? stop.signal.reason.message : err instanceof Error ? err.message : String(err);
      this.vmMessage = message;
      if (match && this.liveId && match.status !== "completed") {
        stopBout(match, message);
        this.orchestrator.recordBout(match);
      }
      if (!cancelled) throw err;
    } finally {
      this.vmTask = undefined;
      this.vmStop = undefined;
      this.liveId = undefined;
      this.postSnapshot(true);
      if (this.panel && !fixture && !this.context.workspaceState.get<string>(this.leaseKey)) {
        this.vmPool.warm();
      }
    }
    return match;
  }

  async stopVm(): Promise<void> {
    this.seriesStop?.abort();
    if (this.vmTask) {
      this.vmStop?.abort(new Error("Match stopped by operator."));
      this.vmMessage = "Stopping the match and disposing of the VM…";
      this.postSnapshot(true);
      // The launch handler owns reporting and persistence for the aborted round.
      await this.vmTask.catch(() => {});
      return;
    }
    const name = this.context.workspaceState.get<string>(this.leaseKey);
    if (!name) return;
    const choice = await vscode.window.showWarningMessage(`Dispose of arena VM ${name} and its disk?`, { modal: true }, "Dispose VM");
    if (choice !== "Dispose VM" || this.context.workspaceState.get(this.leaseKey) !== name) return;
    await removeArenaVm(name);
    await this.context.workspaceState.update(this.leaseKey, undefined);
    this.vmMessage = "Arena closed.";
    this.postSnapshot(true);
  }

  async shutdown(): Promise<void> {
    this.seriesStop?.abort();
    this.vmStop?.abort();
    await Promise.allSettled([
      this.vmTask?.catch(() => {}),
      this.vmPool.dispose(),
    ]);
    this.gateway.dispose();
  }

  dispose(): void {
    if (this.snapshotTimer) clearTimeout(this.snapshotTimer);
    for (const terminal of this.loginTerminals) terminal.dispose();
    void this.vmPool.dispose();
    this.gateway.dispose();
    this.panel?.dispose();
    for (const ch of this.outputChannels.values()) ch.dispose();
    this.outputChannels.clear();
  }
}

let activeController: BattleArenaController | undefined;

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? process.cwd();
  const storage = context.storageUri ?? context.globalStorageUri;
  const orchestrator = new BattleRoyaleOrchestrator(
    workspaceRoot, undefined, undefined, path.join(storage.fsPath, "matches"),
  );
  const controller = new BattleArenaController(context, workspaceRoot, orchestrator);
  activeController = controller;
  await controller.initialize();

  const sidebarProvider = new BattleRoyaleSidebarProvider(orchestrator);

  context.subscriptions.push(
    controller,
    sidebarProvider,
    { dispose: () => void orchestrator.dispose() },
    vscode.window.registerTreeDataProvider("battleRoyale.matchesView", sidebarProvider),
    vscode.commands.registerCommand("battleRoyale.openArena", (matchId?: string) => {
      controller?.open(typeof matchId === "string" ? matchId : undefined);
    }),
    vscode.commands.registerCommand("battleRoyale.newMatch", () => {
      controller.showSetup();
    }),
    vscode.commands.registerCommand("battleRoyale.refreshCatalog", () => {
      controller?.showSetup();
      void controller?.refreshCatalog();
    }),
    vscode.commands.registerCommand("battleRoyale.stopRound", () => {
      return controller?.stopVm();
    }),
    vscode.commands.registerCommand("battleRoyale.exportArchive", async () => {
      const m: MatchState | undefined = orchestrator.getMatch();
      if (!m) {
        void vscode.window.showWarningMessage("No Battle Royale match selected to export.");
        return;
      }
      const picked = await vscode.window.showOpenDialog({
        canSelectFolders: true,
        canSelectFiles: false,
        canSelectMany: false,
        openLabel: "Export Battle Royale Archive Here",
      });
      if (picked?.[0]) {
        const outDir = await orchestrator.exportArchive(m.config.id, picked[0].fsPath);
        void vscode.window.showInformationMessage(`Exported Battle Royale archive to ${outDir}`);
      }
    }),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration(CONFIG_SECTION)) {
        controller?.syncWarmPool();
        controller?.postSnapshot(true);
      }
    }),
  );
}

export async function deactivate(): Promise<void> {
  await activeController?.shutdown();
}
