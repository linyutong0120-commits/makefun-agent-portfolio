// Emberfall Duels — input, turn flow and screens. Rules live in engine.js.
import { attack, attackTargets, canPlay, endTurn, newGame, playCard, spellTargets } from "./engine.js";
import { cardById } from "./cards.js";
import { aiStep } from "./ai.js";
import { floatNumber, render, setLog, toast } from "./render.js";
import { isMuted, sfx, toggleMute } from "./audio.js";

const $ = (id) => document.getElementById(id);
let state = null;
let view = { selectedHand: null, attackerUid: null, targets: [] };
let pendingSpell = null; // hand index waiting for a target click
let busy = false;

function show(screenId) {
  for (const id of ["title-screen", "game-screen", "end-screen"]) {
    $(id).classList.toggle("hidden", id !== screenId);
  }
}

function draw() {
  if (state) render(state, view, handlers);
}

function clearSelection() {
  view = { selectedHand: null, attackerUid: null, targets: [] };
  pendingSpell = null;
}

function heroEl(side) {
  return $(side === "enemy" ? "enemy-hero" : "player-hero");
}

function announceEvents(events, actorName) {
  for (const ev of events || []) {
    if (ev.type === "damage") {
      floatNumber(heroEl(ev.target.side), `-${ev.amount} ♥`);
      heroEl(ev.target.side).classList.remove("shake");
      void heroEl(ev.target.side).offsetWidth;
      heroEl(ev.target.side).classList.add("shake");
      sfx.hurt();
    }
    if (ev.type === "heal") { floatNumber(heroEl(ev.side), `+${ev.amount} ♥`, true); sfx.heal(); }
    if (ev.type === "summon") sfx.summon();
    if (ev.type === "death") setLog(`${actorName} — <b>${cardById(ev.creature.cardId).name}</b> falls.`);
  }
}

function checkEnd() {
  if (!state.winner) return false;
  const won = state.winner === "player";
  $("end-screen").classList.toggle("lost", !won);
  $("end-kicker").textContent = won ? "THE ASH KNIGHT FALLS" : "THE EMBER FADES";
  $("end-title").textContent = won ? "🏆 VICTORY" : "DEFEAT";
  $("end-text").textContent = won
    ? "Ser Vex kneels in the ash. The four suits bow to the Ember Warden — you."
    : "Ser Vex stands over the embers. Shuffle up and take your revenge.";
  $("end-stats").innerHTML = `
    <div><b>${state.turn}</b><span>rounds</span></div>
    <div><b>${state.player.cardsPlayed}</b><span>cards you played</span></div>
    <div><b>${state.player.damageDealt}</b><span>damage to his hero</span></div>
    <div><b>${Math.max(0, state.player.hp)} ♥</b><span>your life left</span></div>`;
  setTimeout(() => { show("end-screen"); won ? sfx.win() : sfx.lose(); }, 900);
  return true;
}

function tryPlay(handIndex, target = null) {
  const card = cardById(state.player.hand[handIndex]);
  const res = playCard(state, "player", handIndex, target);
  if (!res.ok) { toast(res.problem); return false; }
  sfx.play();
  setLog(`You play <b>${card.name}</b>.`);
  announceEvents(res.events, "Your spell lands");
  clearSelection();
  draw();
  checkEnd();
  return true;
}

const handlers = {
  onHandCard(i) {
    if (busy || state.active !== "player" || state.winner) return;
    const problem = canPlay(state, "player", i);
    if (problem) { toast(problem); return; }
    const card = cardById(state.player.hand[i]);
    if (card.kind === "spell" && card.effect.target !== "none") {
      pendingSpell = i;
      view = { selectedHand: i, attackerUid: null, targets: spellTargets(state, "player", card) };
      setLog(`<b>${card.name}</b>: click a glowing target.`);
      draw();
    } else {
      tryPlay(i);
    }
  },
  onCreature(side, uid) {
    if (busy || state.active !== "player" || state.winner) return;
    if (pendingSpell !== null) {
      const target = view.targets.find((t) => t.side === side && t.uid === uid);
      if (target) tryPlay(pendingSpell, target);
      else toast("That is not a legal target for this spell.");
      return;
    }
    if (side === "player") {
      const creature = state.player.board.find((c) => c.uid === uid);
      if (!creature.ready) { toast("It cannot attack yet — it arrived this turn or already attacked."); return; }
      view = { selectedHand: null, attackerUid: uid, targets: attackTargets(state, "player") };
      setLog(`<b>${cardById(creature.cardId).name}</b> (⚔${creature.atk}) — click a glowing target to attack.`);
      draw();
      return;
    }
    if (view.attackerUid !== null) doAttack({ side, uid });
  },
};

function doAttack(target) {
  const attacker = state.player.board.find((c) => c.uid === view.attackerUid);
  const res = attack(state, "player", view.attackerUid, target);
  if (!res.ok) { toast(res.problem); return; }
  sfx.attack();
  setLog(`Your <b>${cardById(attacker.cardId).name}</b> attacks for ${attacker.atk}!`);
  announceEvents(res.events, "Steel rings");
  clearSelection();
  draw();
  checkEnd();
}

$("enemy-hero").addEventListener("click", () => {
  if (busy || !state || state.active !== "player") return;
  if (pendingSpell !== null) {
    const target = view.targets.find((t) => t.side === "enemy" && t.uid === null);
    if (target) tryPlay(pendingSpell, target); else toast("That spell cannot hit a hero.");
  } else if (view.attackerUid !== null) doAttack({ side: "enemy", uid: null });
});
$("player-hero").addEventListener("click", () => {
  if (busy || !state || pendingSpell === null) return;
  const target = view.targets.find((t) => t.side === "player" && t.uid === null);
  if (target) tryPlay(pendingSpell, target);
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function runEnemyTurn() {
  busy = true;
  clearSelection();
  draw();
  await sleep(650);
  let guard = 0;
  while (!state.winner && guard++ < 24) {
    const hpBefore = state.player.hp;
    const line = aiStep(state);
    if (!line) break;
    setLog(line);
    if (state.player.hp < hpBefore) {
      floatNumber(heroEl("player"), `-${hpBefore - state.player.hp} ♥`);
      sfx.hurt();
    } else sfx.play();
    draw();
    if (checkEnd()) { busy = false; return; }
    await sleep(780);
  }
  endTurn(state);
  busy = false;
  setLog(`Round ${state.turn}: you draw a card and your mana refills to ${state.player.mana}.`);
  sfx.draw();
  draw();
  checkEnd();
}

$("end-turn-btn").addEventListener("click", () => {
  if (busy || !state || state.active !== "player" || state.winner) return;
  clearSelection();
  endTurn(state); // hands over to Ser Vex
  setLog("You end your turn. Ser Vex rises…");
  draw();
  runEnemyTurn();
});

function startGame(seed) {
  state = newGame(seed);
  busy = false;
  clearSelection();
  show("game-screen");
  setLog("The duel begins. Play a card, then end your turn when ready.");
  draw();
}

$("start-btn").addEventListener("click", () => startGame());
$("again-btn").addEventListener("click", () => startGame());
$("restart-btn").addEventListener("click", () => startGame());
$("help-btn").addEventListener("click", () => $("help").classList.remove("hidden"));
$("help-close").addEventListener("click", () => $("help").classList.add("hidden"));
$("mute-btn").addEventListener("click", () => {
  $("mute-btn").textContent = toggleMute() ? "♪ Muted" : "♪ Sound";
});

document.addEventListener("keydown", (e) => {
  if (!state || $("game-screen").classList.contains("hidden")) {
    if (e.key === "Enter") startGame();
    return;
  }
  if (e.key >= "1" && e.key <= "7") handlers.onHandCard(Number(e.key) - 1);
  else if (e.key === " ") { e.preventDefault(); $("end-turn-btn").click(); }
  else if (e.key === "Escape") { clearSelection(); draw(); }
  else if (e.key.toLowerCase() === "m") $("mute-btn").click();
});

// Deterministic showcase states for screenshots: #shot-battle, #shot-win, #shot-lose.
// They build a real mid-game position through the engine, then render it.
function showcase(kind) {
  startGame(20261218);
  const s = state;
  s.turn = 5;
  s.player.hp = kind === "lose" ? 0 : 21;
  s.enemy.hp = kind === "win" ? 0 : 17;
  s.player.maxMana = s.player.mana = 5;
  s.enemy.maxMana = s.enemy.mana = 5;
  const put = (side, id, ready) => {
    const card = cardById(id);
    s[side].board.push({
      uid: 9000 + s[side].board.length + (side === "enemy" ? 100 : 0),
      cardId: id, atk: card.atk, life: card.life, maxLife: card.life,
      guard: !!card.guard, swift: !!card.swift, ready,
    });
  };
  put("enemy", "briar-bear", false);
  put("enemy", "ember-fox", false);
  put("enemy", "storm-dancer", false);
  put("player", "pearl-knight", true);
  put("player", "cinder-imp", true);
  put("player", "thorn-squire", false);
  s.player.hand = ["spark-lance", "ash-golem", "healing-rain", "gale-rider", "second-wind"];
  s.enemy.hand = ["wildfire", "oak-warden", "tide-sprite"];
  if (kind === "battle") {
    view = { selectedHand: 0, attackerUid: s.player.board[0].uid, targets: attackTargets(s, "player") };
    setLog("Your <b>Pearl Knight</b> (⚔3) — click a glowing target to attack. ◆ Guards first!");
    draw();
  } else {
    s.winner = kind === "win" ? "player" : "enemy";
    draw();
    checkEnd();
    show("end-screen"); // screenshots should not wait for the flourish delay
  }
}

const hash = location.hash.replace("#", "");
if (hash === "shot-battle") showcase("battle");
else if (hash === "shot-win") showcase("win");
else if (hash === "shot-lose") showcase("lose");
else show("title-screen");
