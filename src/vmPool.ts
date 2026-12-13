// Pre-warmed Disposable VM Standby Pool.
// Keeps at most one never-used, egress-sealed Ubuntu 24.04 VM ready in the background so
// starting a match claims a clean isolated VM in <1s instead of a ~35s cold Multipass launch.
// Every match still owns and permanently deletes its own VM — no VM is ever reused across matches.
import { provisionSealedVm, removeArenaVm, type WarmStandbyHandle } from "./disposableVm";
import { findProgram } from "./program";

const STANDBY_TTL_MS = 25 * 60_000;
const STANDBY_GUEST_EXPIRY_MINUTES = 30;

export interface VmStandbyPoolOptions {
  assets: string;
  readStandbyLease: () => string | undefined;
  writeStandbyLease: (name: string | undefined) => PromiseLike<void>;
  isEnabled: () => boolean;
  onStateChange?: (status: "idle" | "warming" | "ready") => void;
}

export class VmStandbyPool implements WarmStandbyHandle {
  private readyName: string | undefined;
  private warming: Promise<string | undefined> | undefined;
  private warmAbort: AbortController | undefined;
  private ttlTimer: NodeJS.Timeout | undefined;
  private disposed = false;

  constructor(private readonly opts: VmStandbyPoolOptions) {}

  get state(): "idle" | "warming" | "ready" {
    if (this.readyName) return "ready";
    if (this.warming) return "warming";
    return "idle";
  }

  private notify(): void {
    this.opts.onStateChange?.(this.state);
  }

  private clearTtl(): void {
    if (this.ttlTimer) {
      clearTimeout(this.ttlTimer);
      this.ttlTimer = undefined;
    }
  }

  /** Cleans up any orphaned standby VM left behind by an unexpected host crash. */
  async reapOrphan(): Promise<void> {
    const stale = this.opts.readStandbyLease();
    if (!stale || stale === this.readyName) return;
    await removeArenaVm(stale).catch(() => {});
    if (this.opts.readStandbyLease() === stale) {
      await this.opts.writeStandbyLease(undefined);
    }
  }

  /** Starts warming a fresh standby VM in the background if enabled and idle. */
  warm(): void {
    if (this.disposed || this.readyName || this.warming) return;
    if (!this.opts.isEnabled() || !findProgram("multipass")) return;

    const ac = new AbortController();
    this.warmAbort = ac;
    const task = (async (): Promise<string | undefined> => {
      try {
        const name = await provisionSealedVm({
          assets: this.opts.assets,
          fighters: 12,
          memory: "2G",
          expiryMinutes: STANDBY_GUEST_EXPIRY_MINUTES,
          stageGuestScripts: true,
          signal: ac.signal,
          onReserved: reserved => this.opts.writeStandbyLease(reserved),
        });
        if (ac.signal.aborted || this.disposed || !this.opts.isEnabled()) {
          await removeArenaVm(name).catch(() => {});
          await this.opts.writeStandbyLease(undefined);
          return undefined;
        }
        this.readyName = name;
        this.clearTtl();
        this.ttlTimer = setTimeout(() => {
          void this.discard();
        }, STANDBY_TTL_MS);
        this.ttlTimer.unref?.();
        return name;
      } catch {
        const leased = this.opts.readStandbyLease();
        if (leased) {
          await removeArenaVm(leased).catch(() => {});
          await this.opts.writeStandbyLease(undefined);
        }
        return undefined;
      } finally {
        if (this.warmAbort === ac) {
          this.warming = undefined;
          this.warmAbort = undefined;
        }
        this.notify();
      }
    })();

    this.warming = task;
    this.notify();
  }

  /**
   * Claims the standby VM for exclusive single-match ownership, or joins an in-flight warm.
   * Returns undefined if no standby VM is available.
   */
  async claim(signal?: AbortSignal): Promise<string | undefined> {
    signal?.throwIfAborted();
    if (this.readyName) {
      const claimed = this.readyName;
      this.readyName = undefined;
      this.clearTtl();
      await this.opts.writeStandbyLease(undefined);
      this.notify();
      return claimed;
    }

    if (!this.warming) return undefined;

    const inflight = this.warming;
    let onAbort: (() => void) | undefined;
    try {
      const result = await (signal
        ? Promise.race([
            inflight,
            new Promise<never>((_, reject) => {
              onAbort = () => reject(signal.reason);
              signal.addEventListener("abort", onAbort, { once: true });
            }),
          ])
        : inflight);
      if (result && this.readyName === result) {
        this.readyName = undefined;
        this.clearTtl();
        await this.opts.writeStandbyLease(undefined);
        this.notify();
        return result;
      }
      return undefined;
    } finally {
      if (signal && onAbort) signal.removeEventListener("abort", onAbort);
    }
  }

  /** Discards any idle or warming standby VM and purges its disk. */
  async discard(): Promise<void> {
    this.clearTtl();
    const ac = this.warmAbort;
    const inflight = this.warming;
    const ready = this.readyName;
    this.readyName = undefined;
    this.warmAbort = undefined;
    this.warming = undefined;
    ac?.abort();
    if (inflight) await inflight.catch(() => {});
    const target = ready ?? this.opts.readStandbyLease();
    if (target) {
      await removeArenaVm(target).catch(() => {});
      await this.opts.writeStandbyLease(undefined);
    }
    this.notify();
  }

  async dispose(): Promise<void> {
    this.disposed = true;
    await this.discard();
  }
}
