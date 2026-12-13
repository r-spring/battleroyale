import type { MatchState } from "./types";

/**
 * The webview copy of a VM match, without data the webview already holds.
 * Every fighter action is also in its round's play-by-play, so the webview
 * rebuilds the action lists. Code revisions only grow, so each post carries
 * just the ones the webview has not seen.
 */
export class LiveView {
  private sent?: { id: string; count: number };

  /** Call when the webview starts over: a new panel or a reload. */
  reset(): void {
    this.sent = undefined;
  }

  view(match: MatchState | undefined): { match?: MatchState; revisions?: { matchId: string; from: number; items: string[] } } {
    if (!match?.bout) return { match };
    const all = match.bout.revisions ?? [];
    const from = this.sent?.id === match.config.id ? Math.min(this.sent.count, all.length) : 0;
    this.sent = { id: match.config.id, count: all.length };
    return {
      match: {
        ...match,
        bout: { ...match.bout, revisions: undefined },
        rounds: match.rounds.map(round => ({
          ...round,
          fighters: Object.fromEntries(Object.entries(round.fighters).map(([id, f]) => [id, { ...f, actions: undefined! }])),
        })),
      },
      revisions: { matchId: match.config.id, from, items: all.slice(from) },
    };
  }
}
