import type { MatchState } from "./types";

/**
 * The webview copy of a VM match leaves out each fighter's action list. Every
 * action is also in its round's play-by-play, and the webview rebuilds the
 * lists from there, as it already does for recordings. The archive is untouched.
 */
export function withoutActions(match: MatchState): MatchState {
  return {
    ...match,
    rounds: match.rounds.map(round => ({
      ...round,
      fighters: Object.fromEntries(Object.entries(round.fighters).map(([id, f]) => [id, { ...f, actions: undefined! }])),
    })),
  };
}
