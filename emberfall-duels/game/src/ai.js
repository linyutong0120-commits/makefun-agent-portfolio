// Ser Vex's brain: readable, beatable, and fond of favourable trades.
// He plans a whole turn as a list of moves the UI then plays back slowly.
import { attack, attackTargets, canPlay, playCard, spellTargets } from "./engine.js";
import { cardById as byId } from "./cards.js";

function boardValue(state, side) {
  return state[side].board.reduce((n, c) => n + c.atk * 2 + c.life + (c.guard ? 2 : 0), 0);
}

// Pick the spell target Vex likes: kill a creature, else burn the hero if it
// brings lethal closer, else the biggest creature he can wound.
function spellTarget(state, card) {
  const targets = spellTargets(state, "enemy", card);
  const dmg = card.effect.damage || 0;
  const killable = targets
    .filter((t) => t.side === "player" && t.uid !== null)
    .map((t) => ({ t, c: state.player.board.find((x) => x.uid === t.uid) }))
    .filter(({ c }) => c && c.life <= dmg)
    .sort((a, b) => b.c.atk - a.c.atk)[0];
  if (killable) return killable.t;
  if (card.effect.target === "any" && state.player.hp <= dmg + 6) return { side: "player", uid: null };
  const biggest = targets
    .filter((t) => t.side === "player" && t.uid !== null)
    .sort((a, b) => {
      const ca = state.player.board.find((x) => x.uid === a.uid);
      const cb = state.player.board.find((x) => x.uid === b.uid);
      return (cb?.atk || 0) - (ca?.atk || 0);
    })[0];
  return biggest?.t || targets.find((t) => t.uid === null && t.side === "player") || targets[0] || null;
}

// One planned move at a time, so the UI can animate between them.
// Returns a description string, or null when Vex is done.
export function aiStep(state) {
  if (state.winner || state.active !== "enemy") return null;
  const e = state.enemy;

  // 1. Play the most expensive affordable card; hold burn spells with no target.
  const playable = e.hand
    .map((id, i) => ({ card: byId(id), i }))
    .filter(({ i }) => !canPlay(state, "enemy", i))
    .filter(({ card }) => card.kind === "creature" || card.effect.target === "none" || spellTarget(state, card))
    .sort((a, b) => b.card.cost - a.card.cost);
  if (playable.length) {
    const { card, i } = playable[0];
    // Save a big burn spell for lethal when the hero is nearly dead anyway.
    const target = card.kind === "spell" && card.effect.target !== "none" ? spellTarget(state, card) : null;
    const res = playCard(state, "enemy", i, target);
    if (res.ok) return `Ser Vex plays <b>${card.name}</b>.`;
  }

  // 2. Attack: lethal first, then trades he survives, then the hero.
  const ready = e.board.filter((c) => c.ready && c.atk > 0);
  for (const attacker of ready) {
    const targets = attackTargets(state, "enemy");
    const hero = targets.find((t) => t.uid === null);
    const totalReady = ready.reduce((n, c) => n + c.atk, 0);
    if (hero && totalReady >= state.player.hp) {
      attack(state, "enemy", attacker.uid, hero);
      return `Ser Vex attacks your hero with <b>${byId(attacker.cardId).name}</b>!`;
    }
    const goodTrade = targets
      .filter((t) => t.uid !== null)
      .map((t) => ({ t, c: state.player.board.find((x) => x.uid === t.uid) }))
      .filter(({ c }) => c && attacker.atk >= c.life && (c.atk < attacker.life || c.atk >= 3))
      .sort((a, b) => b.c.atk - a.c.atk)[0];
    if (goodTrade) {
      attack(state, "enemy", attacker.uid, goodTrade.t);
      return `Ser Vex trades <b>${byId(attacker.cardId).name}</b> into your <b>${byId(goodTrade.c.cardId).name}</b>.`;
    }
    if (hero && boardValue(state, "enemy") >= boardValue(state, "player") - 4) {
      attack(state, "enemy", attacker.uid, hero);
      return `Ser Vex hits your hero with <b>${byId(attacker.cardId).name}</b> for ${attacker.atk}.`;
    }
    const anyTarget = targets.find((t) => t.uid !== null) || hero;
    if (anyTarget) {
      attack(state, "enemy", attacker.uid, anyTarget);
      return `Ser Vex attacks with <b>${byId(attacker.cardId).name}</b>.`;
    }
  }
  return null;
}
