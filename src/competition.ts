import type { BoutRules, MatchState } from "./types";

export type Series = NonNullable<BoutRules["series"]>;
export type Format = Series["format"];

export function seriesPlan(match: MatchState, format: Format) {
  const n = match.config.roster.length;
  const paid = match.config.roster.filter(f => f.model !== "local").length;
  const games = format === "league" ? n * (n - 1) / 2 : n - 1;
  const seats = format === "league" ? paid * (n - 1) : Math.min(2, paid) * games;
  const rules = match.bout!;
  const budget = match.config.rounds * (seats * (rules.requests ?? rules.turns) + (rules.judgeId ? games : 0));
  return { games, budget };
}

// Original roster indices are stable even though each duel uses slots 1 and 2.
export async function runSchedule(format: Format, count: number,
  duel: (left: number, right: number) => Promise<number | undefined>) {
  if (format === "league") {
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) await duel(i, j);
    }
    return;
  }
  let field = Array.from({ length: count }, (_, i) => i);
  while (field.length > 1) {
    const nextSize = 2 ** (Math.ceil(Math.log2(field.length)) - 1);
    const byes = 2 * nextSize - field.length;
    const next = field.slice(0, byes);
    for (let i = byes; i < field.length; i += 2) {
      const winner = await duel(field[i], field[i + 1]);
      if (winner !== field[i] && winner !== field[i + 1]) throw new Error("Bracket stopped. Neither fighter scored.");
      next.push(winner);
    }
    field = next;
  }
  return field[0];
}

export function rankings(matches: MatchState[], seriesId?: string) {
  const rows = new Map<string, { name: string; games: number; wins: number; points: number;
    ms: number; replies: number; tokens: number; metered: number }>();
  for (const match of matches) {
    const rules = match.bout;
    if (!rules || match.status !== "completed" || match.rounds.some(r => !r.dossier || r.dossier.reviewReason)) continue;
    if (seriesId && rules.series?.id !== seriesId) continue;
    for (const seat of match.memory.standings) {
      const name = seriesId ? seat.label : seat.model;
      const row = rows.get(name) ?? { name, games: 0, wins: 0, points: 0, ms: 0, replies: 0, tokens: 0, metered: 0 };
      row.games++;
      row.points += seat.cumulativePoints;
      if (seat.slotId === match.winnerSlotId) row.wins++;
      for (const reply of rules.replies?.[seat.slotId] ?? []) {
        row.ms += reply.ms;
        row.replies++;
        if (reply.tokens !== undefined) {
          row.tokens += reply.tokens;
          row.metered++;
        }
      }
      rows.set(name, row);
    }
  }
  return [...rows.values()].sort((a, b) => b.wins - a.wins || b.points - a.points || a.name.localeCompare(b.name));
}

export function seriesResults(matches: MatchState[], series: Series) {
  const games = matches.filter(m => m.bout?.series?.id === series.id).sort((a, b) => a.createdAt - b.createdAt);
  const table = rankings(games, series.id);
  const finished = table.reduce((n, row) => n + row.games, 0) / 2;
  const last = games.at(-1);
  const winner = series.format === "bracket"
    ? last?.memory.standings.find(s => s.slotId === last.winnerSlotId)?.label
    : table.filter(r => r.wins === table[0].wins && r.points === table[0].points).map(r => r.name).join(" & ");
  return { table, finished, count: series.count, format: series.format,
    winner: finished === series.count ? winner : undefined,
    fixtures: games.map(m => ({ id: m.config.id, pair: m.config.roster.map(f => f.label).join(" vs "),
      result: m.memory.standings.find(s => s.slotId === m.winnerSlotId)?.label
        ?? (m.rounds.some(r => r.dossier?.reviewReason) ? "Needs grades" : m.status === "completed" ? "No winner" : m.status) })) };
}
