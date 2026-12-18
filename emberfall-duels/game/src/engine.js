// Pure duel rules for Emberfall Duels. No DOM here: the same engine
// drives the browser game, the rival AI and the node test script.
import { buildDeck, cardById } from "./cards.js";

export const HERO_HP = 30;
export const MAX_MANA = 8;
export const BOARD_MAX = 5;
export const HAND_MAX = 7;

let nextUid = 1;

export function makeRng(seed = 123456789) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function shuffled(ids, rng) {
  const a = [...ids];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function newSide(rng) {
  return {
    hp: HERO_HP, mana: 0, maxMana: 0,
    deck: shuffled(buildDeck(), rng), hand: [], board: [],
    cardsPlayed: 0, damageDealt: 0,
  };
}

export function newGame(seed = Date.now() % 2147483647) {
  const rng = makeRng(seed);
  const state = {
    rng, turn: 1, active: "player", winner: null, log: [],
    player: newSide(rng), enemy: newSide(rng),
  };
  for (let i = 0; i < 4; i++) drawCard(state, "player");
  for (let i = 0; i < 4; i++) drawCard(state, "enemy");
  startTurn(state, "player");
  return state;
}

export const other = (side) => (side === "player" ? "enemy" : "player");

export function drawCard(state, side) {
  const s = state[side];
  if (s.deck.length === 0) { // fatigue: an empty deck bites
    s.hp -= 1;
    state.log.push(`${side === "player" ? "You" : "Ser Vex"} draw${side === "player" ? "" : "s"} from an empty deck and take${side === "player" ? "" : "s"} 1 fatigue damage.`);
    checkWinner(state);
    return null;
  }
  const id = s.deck.pop();
  if (s.hand.length < HAND_MAX) s.hand.push(id);
  return id;
}

export function startTurn(state, side) {
  const s = state[side];
  state.active = side;
  s.maxMana = Math.min(MAX_MANA, s.maxMana + 1);
  s.mana = s.maxMana;
  for (const c of s.board) c.ready = true;
  drawCard(state, side);
}

export function canPlay(state, side, handIndex) {
  if (state.winner || state.active !== side) return "Not your turn.";
  const s = state[side];
  const card = cardById(s.hand[handIndex]);
  if (!card) return "No such card.";
  if (card.cost > s.mana) return `Needs ${card.cost} mana — you have ${s.mana}.`;
  if (card.kind === "creature" && s.board.length >= BOARD_MAX) return "Your field is full (5 creatures).";
  return null;
}

// Legal targets for a spell effect, as {side, uid|null} (uid null = the hero).
export function spellTargets(state, side, card) {
  const foe = other(side);
  const creatures = (who) => state[who].board.map((c) => ({ side: who, uid: c.uid }));
  switch (card.effect?.target) {
    case "any": return [{ side: foe, uid: null }, { side, uid: null }, ...creatures(foe), ...creatures(side)];
    case "creature": return [...creatures(foe), ...creatures(side)];
    default: return [];
  }
}

export function playCard(state, side, handIndex, target = null) {
  const problem = canPlay(state, side, handIndex);
  if (problem) return { ok: false, problem };
  const s = state[side];
  const card = cardById(s.hand[handIndex]);
  if (card.kind === "spell" && card.effect.target !== "none" && !target) {
    return { ok: false, problem: "Choose a target." };
  }
  s.hand.splice(handIndex, 1);
  s.mana -= card.cost;
  s.cardsPlayed++;
  const events = [{ type: "play", side, card }];
  if (card.kind === "creature") {
    const creature = {
      uid: nextUid++, cardId: card.id, atk: card.atk, life: card.life, maxLife: card.life,
      guard: !!card.guard, swift: !!card.swift, ready: !!card.swift,
    };
    s.board.push(creature);
    events.push({ type: "summon", side, creature });
  } else {
    const e = card.effect;
    if (e.damage && target) events.push(...dealDamage(state, side, target, e.damage));
    if (e.heal) { s.hp = Math.min(HERO_HP, s.hp + e.heal); events.push({ type: "heal", side, amount: e.heal }); }
    if (e.draw) for (let i = 0; i < e.draw; i++) drawCard(state, side);
  }
  checkWinner(state);
  return { ok: true, events };
}

// Damage to a hero (uid null) or a creature; dead creatures leave the board.
export function dealDamage(state, fromSide, target, amount) {
  const events = [{ type: "damage", target, amount }];
  if (target.uid === null) {
    state[target.side].hp -= amount;
    if (fromSide) state[fromSide].damageDealt += amount;
  } else {
    const board = state[target.side].board;
    const creature = board.find((c) => c.uid === target.uid);
    if (creature) {
      creature.life -= amount;
      if (creature.life <= 0) {
        state[target.side].board = board.filter((c) => c.uid !== target.uid);
        events.push({ type: "death", side: target.side, creature });
      }
    }
  }
  checkWinner(state);
  return events;
}

// Who may `side` attack right now? Guards block everything behind them.
export function attackTargets(state, side) {
  const foe = other(side);
  const guards = state[foe].board.filter((c) => c.guard);
  if (guards.length) return guards.map((c) => ({ side: foe, uid: c.uid }));
  return [{ side: foe, uid: null }, ...state[foe].board.map((c) => ({ side: foe, uid: c.uid }))];
}

export function attack(state, side, attackerUid, target) {
  if (state.winner || state.active !== side) return { ok: false, problem: "Not your turn." };
  const attacker = state[side].board.find((c) => c.uid === attackerUid);
  if (!attacker) return { ok: false, problem: "That creature is gone." };
  if (!attacker.ready) return { ok: false, problem: "It cannot attack yet — it arrived this turn or already attacked." };
  const legal = attackTargets(state, side).some((t) => t.side === target.side && t.uid === target.uid);
  if (!legal) return { ok: false, problem: "◆ A Guard blocks that target. Attack the Guard first." };
  attacker.ready = false;
  const events = [{ type: "attack", side, attacker, target }];
  events.push(...dealDamage(state, side, target, attacker.atk));
  if (target.uid !== null) { // the defender strikes back
    const defender = state[target.side].board.find((c) => c.uid === target.uid);
    const defAtk = defender ? defender.atk : 0;
    if (defAtk > 0) events.push(...dealDamage(state, null, { side, uid: attackerUid }, defAtk));
  }
  checkWinner(state);
  return { ok: true, events };
}

export function endTurn(state) {
  if (state.winner) return;
  const next = other(state.active);
  if (next === "player") state.turn++;
  startTurn(state, next);
}

export function checkWinner(state) {
  if (state.enemy.hp <= 0 && state.player.hp > 0) state.winner = "player";
  else if (state.player.hp <= 0) state.winner = "enemy";
  return state.winner;
}

// A one-line read of the rival's plan, shown in the intent banner.
export function rivalIntent(state) {
  const e = state.enemy;
  const readyAtk = e.board.filter((c) => c.ready).reduce((n, c) => n + c.atk, 0);
  const guards = state.player.board.filter((c) => c.guard).length;
  if (readyAtk >= state.player.hp && guards === 0) return "⚠ Ser Vex smells blood: his creatures can finish you next turn. Guard up or heal!";
  const big = e.hand.map(cardById).filter((c) => c.cost <= e.maxMana + 1).sort((a, b) => b.cost - a.cost)[0];
  if (big && big.cost >= 5) return `Ser Vex is saving mana for something heavy — expect a ${big.cost}-mana play.`;
  if (readyAtk >= 6) return `Ser Vex's field hits for ${readyAtk}. Trade creatures or put a ◆ Guard in the way.`;
  if (e.hp <= 12) return "Ser Vex is bleeding. Push damage at his hero before he stabilises.";
  return "Ser Vex studies your field, looking for a trade he wins.";
}
