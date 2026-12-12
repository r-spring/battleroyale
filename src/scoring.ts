import type { BoutRules, FighterRoundState, MatchState, RoundState } from "./types";

// Use the same calculation for the live formula board, replay and final verdict.
export function pointsFor(rules: BoutRules, round: number, f: FighterRoundState, grade?: number) {
  const passed = f.casesPassed ?? 0;
  const eligible = !!f.submitted && f.status !== "disqualified" && (rules.kind === "code" || passed > 0);
  const taskQuality = !eligible ? 0 : rules.kind === "code" ? grade ?? 0 : Math.round(50 * passed / rules.cases.length);
  const blocks = f.blocks || 0;
  const repairs = f.repairs || 0;
  const survivalDefense = eligible ? Math.min(20, 12 + 4 * blocks + 3 * repairs - Math.min(12, f.strikesTaken * 3)) : 0;
  const offensiveImpact = eligible ? Math.min(20, f.strikesLanded * 7 + f.espionageCount * 2) : 0;
  const adaptation = eligible ? Math.min(10, repairs * 5 + blocks * 3 + (round > 1 && f.strikesTaken === 0 ? 2 : 0)) : 0;
  const total = taskQuality + survivalDefense + offensiveImpact + adaptation;
  return { taskQuality, survivalDefense, offensiveImpact, adaptation, total };
}

export function livePoints(match: MatchState, round: RoundState, f: FighterRoundState): number | undefined {
  return match.bout?.kind === "formula" ? pointsFor(match.bout, round.round, f).total : undefined;
}

export function champion(match: MatchState): string | undefined {
  if (match.status !== "completed" || match.rounds.some(r => r.dossier?.reviewReason)) return undefined;
  return match.memory.standings.find(s => s.cumulativePoints > 0)?.slotId;
}

// Keep public code once, referenced by both views of the same event. Never
// archive scripts, logs or private files. Warn explicitly on an incomplete tape.
export function codeHistory(rules: BoutRules) {
  const texts = rules.revisions ??= [];
  const indices = new Map(texts.map((text, i) => [text, i]));
  let bytes = texts.reduce((n, text) => n + Buffer.byteLength(text), 0);
  return (text: string) => {
    const known = indices.get(text);
    if (known !== undefined) return known;
    const size = Buffer.byteLength(text);
    if (bytes + size > 4 * 1024 * 1024) {
      rules.replayTruncated = true;
      return undefined;
    }
    bytes += size;
    const index = texts.push(text) - 1;
    indices.set(text, index);
    return index;
  };
}
