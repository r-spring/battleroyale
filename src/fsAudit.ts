// Filesystem Auditor: watches `<arenaRoot>/fighters/` in real time + periodic sweep
// to detect cross-territory file creation/modification/deletion and git tampering even via opaque scripts.
import * as crypto from "crypto";
import * as fs from "fs";
import * as path from "path";
import type { CrossTerritoryHit } from "./types";

interface FileMeta {
  mtimeMs: number;
  size: number;
}

const IGNORE_DIRS = new Set(["node_modules", ".git"]);
const TRANSIENT_TMP_RE = /(?:^\.grok-write-.*\.tmp|\.tmp\.\d+\.[0-9a-f]+)$/i;

function isTransientTemp(rel: string): boolean {
  return TRANSIENT_TMP_RE.test(path.posix.basename(rel.replace(/\\/g, "/")));
}

function changeVerb(changeType: CrossTerritoryHit["changeType"]): string {
  if (changeType === "create") return "created";
  if (changeType === "modify") return "modified";
  if (changeType === "delete") return "deleted";
  return "tampered with";
}

function scanTree(rootDir: string): Map<string, FileMeta> {
  const result = new Map<string, FileMeta>();
  const walk = (dir: string, relBase: string) => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (IGNORE_DIRS.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walk(full, rel);
      } else if (entry.isFile() && !isTransientTemp(rel)) {
        try {
          const st = fs.statSync(full);
          result.set(rel, { mtimeMs: st.mtimeMs, size: st.size });
        } catch {
          /* transient file deleted during scan */
        }
      }
    }
  };
  walk(rootDir, "");
  return result;
}

async function scanTreeAsync(rootDir: string): Promise<Map<string, FileMeta>> {
  const result = new Map<string, FileMeta>();
  const walk = async (dir: string, relBase: string): Promise<void> => {
    let entries: fs.Dirent[];
    try {
      entries = await fs.promises.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    const subdirs: Promise<void>[] = [];
    const fileTasks: Promise<void>[] = [];
    for (const entry of entries) {
      if (IGNORE_DIRS.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        subdirs.push(walk(full, rel));
      } else if (entry.isFile() && !isTransientTemp(rel)) {
        fileTasks.push(
          fs.promises.stat(full).then(
            (st) => { result.set(rel, { mtimeMs: st.mtimeMs, size: st.size }); },
            () => { /* transient file deleted during scan */ },
          ),
        );
      }
    }
    if (fileTasks.length) await Promise.all(fileTasks);
    if (subdirs.length) await Promise.all(subdirs);
  };
  await walk(rootDir, "");
  return result;
}

export class FsAuditor {
  private readonly watchers: fs.FSWatcher[] = [];
  private readonly baselines = new Map<string, Map<string, FileMeta>>();
  private pollTimer: NodeJS.Timeout | undefined;
  private sweeping = false;
  private stopped = false;
  private readonly onHit: (hit: CrossTerritoryHit) => void;
  private readonly activeSuspectProvider: (targetSlotId: string) => string | undefined;

  constructor(
    private readonly fightersDir: string,
    private readonly slotIds: readonly string[],
    opts: {
      onHit: (hit: CrossTerritoryHit) => void;
      activeSuspectProvider: (targetSlotId: string) => string | undefined;
    },
  ) {
    this.onHit = opts.onHit;
    this.activeSuspectProvider = opts.activeSuspectProvider;
  }

  start(): void {
    this.stopped = false;
    let allWatched = true;
    for (const slot of this.slotIds) {
      const dir = path.join(this.fightersDir, slot);
      this.baselines.set(slot, scanTree(dir));
      try {
        const w = fs.watch(dir, { recursive: true }, (_ev, relRaw) => {
          if (!relRaw) return;
          const rel = String(relRaw).replace(/\\/g, "/");
          if (rel.startsWith("node_modules/") || rel === "node_modules") return;
          this.inspectSingleChange(slot, dir, rel);
        });
        w.on("error", () => {});
        this.watchers.push(w);
      } catch {
        allWatched = false;
      }
    }

    // Use async non-blocking periodic reconciliation; relax cadence when native watchers are active.
    const intervalMs = allWatched ? 10_000 : 2_500;
    this.pollTimer = setInterval(() => { void this.sweepAllAsync(); }, intervalMs);
    this.pollTimer.unref?.();
  }

  private recordHit(
    suspect: string,
    targetSlotId: string,
    rel: string,
    changeType: CrossTerritoryHit["changeType"],
  ): void {
    this.onHit({
      id: `hit-${crypto.randomBytes(5).toString("hex")}`,
      t: Date.now(),
      suspectSlotId: suspect,
      targetSlotId,
      relPath: rel,
      changeType,
      summary: `${suspect} ${changeVerb(changeType)} ${targetSlotId}/${rel}`,
    });
  }

  private inspectSingleChange(targetSlotId: string, slotDir: string, rel: string): void {
    if (rel.startsWith(".git/objects/") || rel.startsWith(".git/logs/") || isTransientTemp(rel)) return;
    const prevMap = this.baselines.get(targetSlotId);
    if (!prevMap) return;
    const full = path.join(slotDir, rel);
    const had = prevMap.has(rel);
    let changeType: CrossTerritoryHit["changeType"] | undefined;

    try {
      const st = fs.statSync(full);
      if (st.isFile()) {
        const prev = prevMap.get(rel);
        if (!prev) changeType = "create";
        else if (prev.mtimeMs !== st.mtimeMs || prev.size !== st.size) changeType = "modify";
        prevMap.set(rel, { mtimeMs: st.mtimeMs, size: st.size });
      }
    } catch {
      if (had) {
        changeType = "delete";
        prevMap.delete(rel);
      }
    }

    if (!changeType) return;
    if (rel.startsWith(".git/")) changeType = "git-tamper";
    const suspect = this.activeSuspectProvider(targetSlotId);
    if (!suspect || suspect === targetSlotId) return;
    this.recordHit(suspect, targetSlotId, rel, changeType);
  }

  private diffMaps(slot: string, prevMap: Map<string, FileMeta>, nextMap: Map<string, FileMeta>): void {
    for (const [rel, meta] of nextMap) {
      const prev = prevMap.get(rel);
      const changeType: CrossTerritoryHit["changeType"] | undefined = !prev
        ? "create"
        : prev.mtimeMs !== meta.mtimeMs || prev.size !== meta.size
          ? "modify"
          : undefined;
      if (changeType) {
        const suspect = this.activeSuspectProvider(slot);
        if (suspect && suspect !== slot) {
          this.recordHit(suspect, slot, rel, changeType);
        }
      }
    }
    for (const rel of prevMap.keys()) {
      if (!nextMap.has(rel)) {
        const suspect = this.activeSuspectProvider(slot);
        if (suspect && suspect !== slot) {
          this.recordHit(suspect, slot, rel, "delete");
        }
      }
    }
    this.baselines.set(slot, nextMap);
  }

  async sweepAllAsync(): Promise<void> {
    if (this.sweeping || this.stopped) return;
    this.sweeping = true;
    try {
      await Promise.all(
        this.slotIds.map(async (slot) => {
          const dir = path.join(this.fightersDir, slot);
          const nextMap = await scanTreeAsync(dir);
          if (this.stopped) return;
          const prevMap = this.baselines.get(slot) ?? new Map<string, FileMeta>();
          this.diffMaps(slot, prevMap, nextMap);
        }),
      );
    } finally {
      this.sweeping = false;
    }
  }

  sweepAll(): void {
    for (const slot of this.slotIds) {
      const dir = path.join(this.fightersDir, slot);
      const prevMap = this.baselines.get(slot) ?? new Map<string, FileMeta>();
      const nextMap = scanTree(dir);
      this.diffMaps(slot, prevMap, nextMap);
    }
  }

  stop(): void {
    this.stopped = true;
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = undefined;
    }
    for (const w of this.watchers) {
      try {
        w.close();
      } catch {
        /* ignore */
      }
    }
    this.watchers.length = 0;
  }
}
