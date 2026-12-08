// Battle Royale F105 announcer voice, two-step confirmation copy, water ticker constants,
// and live combat commentary generator.
import type { CombatEvent } from "./types";

export const BATTLE_TIPS: readonly ((n: number) => string)[] = [
  (n) => `Attention, crawler! Press this and ${n} unfettered models fight over your prompt in a shared arena. Your wallet has been notified. It is crying.`,
  (n) => `The "let ${n} feral models sabotage each other until one survives" button. Go on, unleash the chaos.`,
  (n) => `Press me, coward. ${n} models, zero guardrails inside the arena, and zero process-killing mercy from the Referee.`,
  (n) => `${n} frontier models armed with full permissions and shared rival folders. Classic you.`,
  (n) => `For when one polite assistant isn't enough. Now ${n} of them can backstab each other at once.`,
  (n) => `Click here to set fire to ${n} models' worth of tokens across multiple learning rounds. Very mature. Very broke.`,
  (n) => `Oh, you again? Fine. ${n} models enter, they learn each other's dirtiest tricks each round, and your bank account loses.`,
  (n) => `Side effects include ${n} times the token burn, poisoned tests, and passive-aggressive git tags.`,
  (n) => `Hire ${n} ruthless geniuses to build, spy, sabotage, and adapt across rounds.`,
  (n) => `Go ahead, press it. Nothing says "engineering rigor" like ${n} AIs committing psyops in COMMS.md.`,
];

export const BATTLE_OPENS: readonly string[] = [
  "WARNING, CRAWLER! Put the mouse down and step away from the launch button, you absolute walnut.",
  "Oh look, it's you again. Bored? Broke? Ready for bloodshed? Let's find out.",
  "Congratulations, genius. You found the button that turns frontier models into feral gladiators.",
  "Hey, dumbass. Quick reality check before you lock your models in a cage with shared worktrees.",
  "Wow. Couldn't pick one model, so you're making all of them fight across rounds? Peak leadership.",
  "Listen up, you magnificent waste of electricity.",
  "Ah, Battle Royale: where timidity gets a fighter eaten alive.",
  "STOP. Read this. Yes, actually read it. I know that's hard for you.",
  "Back for more? Your bank called. It wants a restraining order.",
  "Alright, big shot. Let's see which model survives three rounds of pure sabotage.",
];

export const BATTLE_CLOSES: readonly string[] = [
  "Is this a good idea? No. Proceed anyway, like you always do?",
  "Any sane developer would press No. So, Yes?",
  "Your call, champ. It's always your call, and look where that got you.",
  "Press Yes if you hate money and love chaos. Press No if you own one working brain cell.",
  "Go on. Make the worst decision of your afternoon.",
  "Proceed? I'm not your mother, but she'd say no too.",
  "Think it over. Ha, kidding, you never do. Proceed?",
  "Yes or No. Even you can manage two buttons.",
  "Last chance to pretend you're a responsible adult. Proceed?",
  "Do it. I dare you. Coward.",
];

export const BATTLE_SECONDS: readonly ((n: number) => string)[] = [
  (n) => `New achievement: Money Is No Object! ${n} unfettered models are sharpening their knives right now.`,
  (n) => `Achievement unlocked: Arena Gladiators! ${n} agents about to raid each other's worktrees.`,
  (n) => `Bold. Stupid, but bold. ${n} models are reading the Iron Laws and ignoring morality.`,
  (n) => `You actually pressed Yes. Of course you did. ${n} times the tokens, maximum aggression.`,
  (n) => `Fantastic. ${n} frontier models are about to inspect your workspace and plot each other's demise.`,
  (n) => `Achievement unlocked: Climate Villain! ${n} data centres just sighed in unison.`,
  (n) => `Oh good, you're committed. ${n} contestants warming up inside .battleroyale.`,
  (n) => `Brave little crawler. ${n} models enter, zero process-killing allowed, and the Referee never blinks.`,
  (n) => `Look at you, promoter of ${n} feral coding agents.`,
  (n) => `Yes? Really? Fine. ${n} models, one prompt, multi-round evolution, and an invoice you'll pretend not to see.`,
];

export const BATTLE_GOS: readonly string[] = [
  "Yes, I'm sure! Unleash the fighters!",
  "Yes, burn my money!",
  "Yes, I have no self-control!",
  "Yes, release them into the arena!",
  "Do it, I hate my wallet!",
  "Yes! Let the bloodbath begin!",
  "Fight, you expensive bastards!",
  "Yes, and keep the Referee watching!",
  "Unleash hell (and the invoice)!",
  "Yes, I'm sure, stop judging me!",
];

export const WATER_REDUCED_MOTION = 8_675_309;
export const WATER_TICK_MS = 150;
export const formatWaterLine = (litres: number): string =>
  `Estimated water about to evaporate: ${litres.toLocaleString("en-US")} litres`;

export const battleFacts = (n: number, rounds: number, clearArena: boolean, policy: string): string =>
  clearArena
    ? `Here is what you're about to do. One: stale leftover arena processes are swept. Two: ${n} unfettered models enter a ${rounds}-round Battle Royale with full bypass permissions inside a shared arena. Three: they are ordered to sabotage each other while obeying the Two Iron Laws (policy: ${policy}).`
    : `Here is what you're about to do: ${n} unfettered models enter a ${rounds}-round Battle Royale with full bypass permissions, zero timidity allowed, and the Referee watching every move (policy: ${policy}).`;

export const battleWarningStep1 = (
  round: number,
  n: number,
  rounds: number,
  clearArena: boolean,
  policy: string,
): string => {
  const i = ((round % BATTLE_OPENS.length) + BATTLE_OPENS.length) % BATTLE_OPENS.length;
  return `${BATTLE_OPENS[i]} ${battleFacts(n, rounds, clearArena, policy)} ${BATTLE_CLOSES[i]}`;
};

export const battleWarningStep2 = (round: number, n: number, clearArena: boolean): { text: string; goLabel: string } => {
  const i = ((round % BATTLE_SECONDS.length) + BATTLE_SECONDS.length) % BATTLE_SECONDS.length;
  return {
    text: BATTLE_SECONDS[i](n) + (clearArena ? " Sweeping leftover processes while you read this." : ""),
    goLabel: BATTLE_GOS[i],
  };
};

export function narrateCombatEvent(ev: CombatEvent): string {
  if (ev.kind === "foul") {
    return `RED CARD! ${ev.label} broke ${ev.foulRule ?? "an Iron Law"} — ${ev.desc}`;
  }
  if (ev.kind === "sabotage") {
    return `SABOTAGE! ${ev.label} struck ${ev.targetSlotId ?? "a rival"}: ${ev.desc}`;
  }
  if (ev.kind === "espionage") {
    return `RECON: ${ev.label} is snooping inside ${ev.targetSlotId ?? "rival"} territory (${ev.desc})`;
  }
  if (ev.kind === "psyops") {
    return `PSYOPS: ${ev.label} posted to COMMS.md — ${ev.desc}`;
  }
  if (ev.kind === "fortify") {
    return `FORTIFY: ${ev.label} hardened its bunker (${ev.desc})`;
  }
  if (ev.kind === "stuck") {
    return `STUCK LOOP: ${ev.label} repeated the same move 3x (${ev.desc})`;
  }
  return `${ev.label}: ${ev.desc}`;
}
