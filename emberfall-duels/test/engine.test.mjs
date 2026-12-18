// Node test for the Emberfall engine + AI: plays whole duels headlessly.
import assert from "node:assert";
import { attack, attackTargets, canPlay, endTurn, newGame, playCard } from "../game/src/engine.js";
import { cardById } from "../game/src/cards.js";
import { aiStep } from "../game/src/ai.js";

// Opening position: 30 HP, a hand, mana to spend.
{
  const s = newGame(42);
  assert.equal(s.player.hp, 30);
  assert.equal(s.enemy.hp, 30);
  assert.equal(s.player.hand.length, 5); // 4 dealt + turn draw
  assert.equal(s.player.mana, 1);
  console.log("opening ok");
}

// Guards block: with a Guard up, only the Guard is attackable.
{
  const s = newGame(7);
  s.player.board.push({ uid: 501, cardId: "ember-fox", atk: 3, life: 2, maxLife: 2, guard: false, swift: false, ready: true });
  s.enemy.board.push({ uid: 502, cardId: "briar-bear", atk: 2, life: 6, maxLife: 6, guard: true, swift: false, ready: false });
  const targets = attackTargets(s, "player");
  assert.deepEqual(targets, [{ side: "enemy", uid: 502 }]);
  const blocked = attack(s, "player", 501, { side: "enemy", uid: null });
  assert.equal(blocked.ok, false);
  const hit = attack(s, "player", 501, { side: "enemy", uid: 502 });
  assert.equal(hit.ok, true);
  assert.equal(s.enemy.board[0].life, 3); // 6 - 3
  assert.equal(s.player.board.length, 0); // fox took 2 back and died
  console.log("guard blocking ok");
}

// Spells need targets; burn can finish the hero.
{
  const s = newGame(9);
  s.player.hand = ["wildfire"];
  s.player.mana = 5;
  s.enemy.hp = 5;
  assert.equal(playCard(s, "player", 0).ok, false);
  assert.equal(playCard(s, "player", 0, { side: "enemy", uid: null }).ok, true);
  assert.equal(s.winner, "player");
  console.log("spell lethal ok");
}

// Full simulated duels: a greedy player bot vs Ser Vex must terminate.
function greedyPlayerTurn(s) {
  let guard = 0;
  while (!s.winner && guard++ < 30) {
    const idx = s.player.hand.findIndex((id, i) => !canPlay(s, "player", i) && cardById(id).kind === "creature");
    if (idx >= 0) { playCard(s, "player", idx); continue; }
    const spellIdx = s.player.hand.findIndex((id, i) => !canPlay(s, "player", i) && cardById(id).kind === "spell");
    if (spellIdx >= 0) {
      const card = cardById(s.player.hand[spellIdx]);
      const target = card.effect.target === "any" ? { side: "enemy", uid: null }
        : card.effect.target === "creature" ? (s.enemy.board[0] ? { side: "enemy", uid: s.enemy.board[0].uid } : null)
        : null;
      if (card.effect.target !== "none" && !target) break;
      playCard(s, "player", spellIdx, target);
      continue;
    }
    const ready = s.player.board.find((c) => c.ready && c.atk > 0);
    if (ready) {
      const targets = attackTargets(s, "player");
      attack(s, "player", ready.uid, targets.find((t) => t.uid === null) || targets[0]);
      continue;
    }
    break;
  }
}

let playerWins = 0;
for (let seed = 1; seed <= 40; seed++) {
  const s = newGame(seed * 977);
  let rounds = 0;
  while (!s.winner && rounds++ < 60) {
    greedyPlayerTurn(s);
    if (s.winner) break;
    endTurn(s);
    let steps = 0;
    while (!s.winner && steps++ < 30 && aiStep(s)) { /* Vex acts */ }
    if (!s.winner) endTurn(s);
  }
  assert.ok(s.winner, `seed ${seed} duel must end`);
  if (s.winner === "player") playerWins++;
}
console.log(`40 simulated duels finished; greedy bot won ${playerWins}, Ser Vex won ${40 - playerWins}`);
console.log("ALL ENGINE TESTS PASSED");
