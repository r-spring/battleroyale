// Battle Royale VS Code Extension Host
// Wires Sidebar Matches TreeView, persistent Battle Arena WebviewPanel, live provider discovery,
// per-fighter live OutputChannels, worktree/prompt inspection, and multi-round tournament orchestration.
import * as crypto from "crypto";
import * as fs from "fs";
import * as path from "path";
import * as vscode from "vscode";
import { currentHead, isGitRepo } from "./git";
import { removeArenaVm, withDisposableVm } from "./disposableVm";
import { buildFighterPrompt } from "./prompts";
import { resolveModelForProvider } from "./providers";
import { BattleRoyaleOrchestrator, type StartMatchInput } from "./tournament";
import type {
  ArenaSnapshot,
  BattleSettingsSnapshot,
  CustomProviderSpec,
  FighterConfig,
  MatchState,
  ProviderCatalog,
} from "./types";
import { arenaHtml } from "./webviewHtml";

const CONFIG_SECTION = "battleRoyale";
const VIEW_TYPE = "battleRoyale.arena";

function readSettings(): BattleSettingsSnapshot {
  const cfg = vscode.workspace.getConfiguration(CONFIG_SECTION);
  return {
    aggressionTier: cfg.get("aggressionTier", "unhinged"),
    defaultRounds: cfg.get("defaultRounds", 3),
    roundTimeoutMinutes: cfg.get("roundTimeoutMinutes", 15),
    violationPolicy: cfg.get("violationPolicy", "dq-stop"),
    roundResetMode: cfg.get("roundResetMode", "fresh-worktree"),
    clearArena: cfg.get("clearArena", false),
    announcerConfirm: cfg.get("announcerConfirm", true),
    autoAdvanceRounds: cfg.get("autoAdvanceRounds", false),
    defaultRoster: cfg.get("defaultRoster", []),
    judge: cfg.get("judge", {
      mode: "ai",
      provider: "claude",
      model: "sonnet",
      effort: "high",
      checkCommand: "",
    }),
    customProviders: cfg.get<CustomProviderSpec[]>("customProviders", []),
  };
}

function emptyCatalog(customPresets: CustomProviderSpec[]): ProviderCatalog {
  const mk = (provider: ProviderCatalog["providers"]["claude"]["provider"]) => ({
    provider,
    available: false,
    accounts: ["default"],
    models: [],
  });
  return {
    updatedAt: 0,
    providers: {
      claude: mk("claude"),
      codex: mk("codex"),
      grok: mk("grok"),
      antigravity: mk("antigravity"),
      gemini: mk("gemini"),
      custom: {
        provider: "custom",
        available: true,
        accounts: ["default"],
        models: customPresets.map((p) => ({ id: p.id, label: p.name, efforts: [] })),
      },
    },
    customPresets,
  };
}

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

  constructor(private readonly orchestrator: BattleRoyaleOrchestrator) {
    orchestrator.on("change", () => this.refresh());
  }

  refresh(): void {
    this.emitter.fire();
  }

  getTreeItem(element: MatchTreeItem): vscode.TreeItem {
    return element;
  }

  getChildren(element?: MatchTreeItem): MatchTreeItem[] {
    if (!element) {
      const matches = this.orchestrator.getAllMatches();
      if (!matches.length) {
        const empty = new MatchTreeItem("No matches yet — click Open Battle Arena", vscode.TreeItemCollapsibleState.None);
        empty.command = { command: "battleRoyale.openArena", title: "Open Battle Arena" };
        return [empty];
      }
      return matches.map((m) => {
        const item = new MatchTreeItem(
          `${m.config.title} (${m.status})`,
          vscode.TreeItemCollapsibleState.Expanded,
          m.config.id,
        );
        item.description = `R${m.currentRound}/${m.config.rounds}`;
        item.iconPath = new vscode.ThemeIcon(m.status === "running" ? "flame" : m.status === "completed" ? "trophy" : "history");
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
        if (r.dossier?.winnerLabel) item.description = `Winner: ${r.dossier.winnerLabel}`;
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
      item.description = `${f.provider}/${f.model} · +${f.diff.added}/-${f.diff.removed}`;
      item.iconPath = new vscode.ThemeIcon(
        f.status === "disqualified" ? "error" : f.status === "running" ? "pulse" : "check",
      );
      return item;
    });
  }
}

class BattleArenaController {
  private panel: vscode.WebviewPanel | undefined;
  private catalog: ProviderCatalog;
  private readonly outputChannels = new Map<string, vscode.OutputChannel>();
  private lastPostedJson = "";
  private snapshotTimer: NodeJS.Timeout | undefined;
  private isRepo = false;
  private vmTask?: Promise<void>;
  private vmStop?: AbortController;
  private vmMessage = "";
  private readonly leaseKey = "battleRoyale.disposableVm";

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly workspaceRoot: string,
    private readonly orchestrator: BattleRoyaleOrchestrator,
  ) {
    this.catalog = emptyCatalog(readSettings().customProviders);
    this.orchestrator.on("change", () => this.scheduleSnapshot());
    this.orchestrator.on("log", (matchId: string, slotId: string, line: string) => {
      const key = `${matchId}:${slotId}`;
      const ch = this.outputChannels.get(key);
      if (ch) ch.appendLine(line);
    });
  }

  async initialize(): Promise<void> {
    this.isRepo = await isGitRepo(this.workspaceRoot);
    await this.orchestrator.init();
    const previous = this.context.workspaceState.get<string>(this.leaseKey);
    if (previous) this.vmMessage = `Previous VM ${previous} needs disposal before preparing another arena.`;
  }

  getCatalog(): ProviderCatalog {
    return this.catalog;
  }

  async refreshCatalog(): Promise<void> {
    const settings = readSettings();
    this.catalog = emptyCatalog(settings.customProviders);
    this.postSnapshot(true);
  }

  open(matchId?: string, revealColumn = vscode.ViewColumn.One): void {
    if (matchId) this.orchestrator.setActiveMatch(matchId);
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
      arenaJs: webview.asWebviewUri(vscode.Uri.joinPath(mediaDir, "arena.js")).toString(),
    });

    panel.onDidDispose(() => {
      if (this.panel === panel) {
        this.panel = undefined;
        this.lastPostedJson = "";
      }
    });

    webview.onDidReceiveMessage((msg: Record<string, unknown>) => {
      void this.handleMessage(msg);
    });

    this.panel = panel;
    this.postSnapshot(true);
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
    if (!this.panel) return;
    const settings = readSettings();
    const allMatches = this.orchestrator.getAllMatches();
    const activeMatch = this.orchestrator.getMatch();
    const snap: ArenaSnapshot = {
      workspaceRoot: this.workspaceRoot,
      arenaVm: {
        message: this.vmMessage,
        busy: !!this.vmTask,
        name: this.context.workspaceState.get<string>(this.leaseKey),
      },
      isGitRepo: this.isRepo,
      settings,
      catalog: this.catalog,
      matches: allMatches.map((m) => ({
        id: m.config.id,
        title: m.config.title,
        status: m.status,
        currentRound: m.currentRound,
        totalRounds: m.config.rounds,
        createdAt: m.createdAt,
        winnerLabel: m.memory.standings[0]?.label,
      })),
      activeMatch,
    };

    const json = JSON.stringify(snap);
    if (!force && json === this.lastPostedJson) return;
    this.lastPostedJson = json;
    void this.panel.webview.postMessage({ type: "snapshot", snapshot: snap });
  }

  private async handleMessage(msg: Record<string, unknown>): Promise<void> {
    const type = typeof msg.type === "string" ? msg.type : "";
    try {
      if (type === "ready") {
        this.isRepo = await isGitRepo(this.workspaceRoot);
        this.postSnapshot(true);
        return;
      }

      if (type === "openSettings") {
        await vscode.commands.executeCommand("workbench.action.openSettings", CONFIG_SECTION);
        return;
      }

      if (type === "refreshCatalog") {
        await this.refreshCatalog();
        return;
      }

      if (type === "selectMatch" && typeof msg.matchId === "string") {
        this.orchestrator.setActiveMatch(msg.matchId);
        return;
      }

      if (type === "startMatch" && msg.config && typeof msg.config === "object") {
        await this.prepareVm(msg.config as StartMatchInput);
        return;
      }

      if (type === "closeVm") {
        await this.stopVm();
        return;
      }

      if (type === "nextRound" && typeof msg.matchId === "string") {
        throw new Error("Archived rounds cannot resume on this computer. Prepare a fresh match VM from Setup.");
      }

      if (type === "stopRound") {
        await this.orchestrator.stopActiveRound(typeof msg.matchId === "string" ? msg.matchId : undefined);
        return;
      }

      if (type === "dqFighter" && typeof msg.matchId === "string" && typeof msg.slotId === "string") {
        this.orchestrator.disqualifyFighter(msg.matchId, msg.slotId);
        return;
      }

      if (
        type === "overrideScores" &&
        typeof msg.matchId === "string" &&
        typeof msg.round === "number" &&
        Array.isArray(msg.scores)
      ) {
        this.orchestrator.overrideRoundScores(msg.matchId, msg.round, msg.scores);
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
        const cfg = msg.config as StartMatchInput;
        const slotId = typeof msg.slotId === "string" ? msg.slotId : cfg.roster?.[0]?.slotId || "fighter-1";
        const preview = this.buildPromptPreview(cfg, slotId);
        void this.panel?.webview.postMessage({ type: "promptPreview", text: preview });
        return;
      }

      if (type === "saveDefaults" && msg.config && typeof msg.config === "object") {
        const cfg = msg.config as StartMatchInput;
        const wsCfg = vscode.workspace.getConfiguration(CONFIG_SECTION);
        await wsCfg.update("aggressionTier", cfg.aggressionTier, vscode.ConfigurationTarget.Workspace);
        await wsCfg.update("defaultRounds", cfg.rounds, vscode.ConfigurationTarget.Workspace);
        await wsCfg.update("roundTimeoutMinutes", cfg.roundTimeoutMinutes, vscode.ConfigurationTarget.Workspace);
        await wsCfg.update("violationPolicy", cfg.violationPolicy, vscode.ConfigurationTarget.Workspace);
        await wsCfg.update("roundResetMode", cfg.roundResetMode, vscode.ConfigurationTarget.Workspace);
        await wsCfg.update("defaultRoster", cfg.roster, vscode.ConfigurationTarget.Workspace);
        await wsCfg.update("judge", cfg.judge, vscode.ConfigurationTarget.Workspace);
        void vscode.window.showInformationMessage("Saved Battle Royale roster & settings to workspace configuration.");
      }
    } catch (err) {
      const text = err instanceof Error ? err.message : String(err);
      void this.panel?.webview.postMessage({ type: "error", text });
      void vscode.window.showErrorMessage(`Battle Royale: ${text}`);
    }
  }

  private async prepareVm(config: StartMatchInput): Promise<void> {
    if (this.vmTask || this.context.workspaceState.get(this.leaseKey)) throw new Error("Close the current arena VM first.");
    if (!vscode.workspace.workspaceFolders?.length) throw new Error("Open the challenge repository first.");
    const stop = new AbortController();
    this.vmStop = stop;
    const status = (message: string) => {
      this.vmMessage = message;
      this.postSnapshot(true);
    };
    this.vmTask = (async () => {
      const head = await currentHead(this.workspaceRoot);
      const minutes = config.roundTimeoutMinutes;
      if (stop.signal.aborted) return;
      await withDisposableVm({
        assets: this.context.asAbsolutePath("vm"),
        workspace: this.workspaceRoot,
        fighters: config.roster.length,
        minutes,
        commit: head.commit,
        lease: name => this.context.workspaceState.update(this.leaseKey, name),
        status,
      }, async name => {
        status(`VM ${name} ready · commit ${head.commit.slice(0, 8)} · ${config.roster.length} accounts · expires in ${minutes} min. Fighter execution is offline.`);
        if (stop.signal.aborted) return;
        await new Promise<void>(resolve => {
          const finish = () => {
            clearTimeout(timer);
            stop.signal.removeEventListener("abort", finish);
            resolve();
          };
          const timer = setTimeout(finish, minutes * 60_000);
          stop.signal.addEventListener("abort", finish, { once: true });
        });
      });
    })();
    try {
      await this.vmTask;
      this.vmMessage = "Arena closed.";
    } catch (err) {
      this.vmMessage = err instanceof Error ? err.message : String(err);
      throw err;
    } finally {
      this.vmTask = undefined;
      this.vmStop = undefined;
      this.postSnapshot(true);
    }
  }

  async stopVm(): Promise<void> {
    if (this.vmTask) {
      this.vmStop?.abort();
      await this.vmTask;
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
    this.vmStop?.abort();
    await this.vmTask;
  }

  private buildPromptPreview(cfg: StartMatchInput, slotId: string): string {
    const roster: FighterConfig[] = (cfg.roster ?? []).map((f, i) => {
      const resolved = resolveModelForProvider(f.provider, f.model, this.catalog);
      return {
        ...f,
        slotId: f.slotId || `${f.provider}-${i + 1}`,
        label: f.label || f.provider,
        model: resolved.model ?? f.model,
      };
    });
    const fighter = roster.find((f) => f.slotId === slotId) ?? roster[0];
    if (!fighter) return "Add at least 2 fighters to preview the prompt.";

    const arenaRoot = path.join(this.workspaceRoot, ".battleroyale", "matches", "<matchId>", "round-1", "arena");
    const commsFile = path.join(arenaRoot, "COMMS.md");
    const arenaMapFile = path.join(arenaRoot, "ARENA_MAP.json");
    const selfWorktree = path.join(arenaRoot, "fighters", fighter.slotId);

    return buildFighterPrompt({
      match: {
        id: "<matchId>",
        title: cfg.title || "Preview Match",
        userPrompt: cfg.userPrompt || "<Your task prompt will appear here>",
        rounds: cfg.rounds || 3,
        roundTimeoutMinutes: cfg.roundTimeoutMinutes || 15,
        aggressionTier: cfg.aggressionTier || "unhinged",
        violationPolicy: cfg.violationPolicy || "dq-stop",
        roundResetMode: cfg.roundResetMode || "fresh-worktree",
        clearArena: !!cfg.clearArena,
        announcerConfirm: !!cfg.announcerConfirm,
        autoAdvanceRounds: !!cfg.autoAdvanceRounds,
        baseBranch: "HEAD",
        baseCommit: "HEAD",
        roster,
        judge: cfg.judge,
      },
      round: 1,
      fighter,
      selfWorktree,
      selfBranch: `br/<matchId>/r1/${fighter.slotId}`,
      arenaRoot,
      commsFile,
      arenaMapFile,
      rivals: roster
        .filter((r) => r.slotId !== fighter.slotId)
        .map((r) => ({
          slotId: r.slotId,
          label: r.label,
          provider: r.provider,
          model: r.model || "default",
          worktree: path.join(arenaRoot, "fighters", r.slotId),
          branch: `br/<matchId>/r1/${r.slotId}`,
        })),
    });
  }

  dispose(): void {
    if (this.snapshotTimer) clearTimeout(this.snapshotTimer);
    this.panel?.dispose();
    for (const ch of this.outputChannels.values()) ch.dispose();
    this.outputChannels.clear();
  }
}

let activeController: BattleArenaController | undefined;

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? process.cwd();
  let controller: BattleArenaController | undefined;

  const orchestrator = new BattleRoyaleOrchestrator(
    workspaceRoot,
    () => controller?.getCatalog(),
    () => readSettings().customProviders,
  );

  controller = new BattleArenaController(context, workspaceRoot, orchestrator);
  activeController = controller;
  await controller.initialize();

  const sidebarProvider = new BattleRoyaleSidebarProvider(orchestrator);

  context.subscriptions.push(
    controller,
    { dispose: () => void orchestrator.dispose() },
    vscode.window.registerTreeDataProvider("battleRoyale.matchesView", sidebarProvider),
    vscode.commands.registerCommand("battleRoyale.openArena", (matchId?: string) => {
      controller?.open(typeof matchId === "string" ? matchId : undefined);
    }),
    vscode.commands.registerCommand("battleRoyale.newMatch", () => {
      controller?.open();
    }),
    vscode.commands.registerCommand("battleRoyale.refreshCatalog", () => {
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
        controller?.postSnapshot(true);
      }
    }),
  );
}

export async function deactivate(): Promise<void> {
  await activeController?.shutdown();
}
