// DOM rendering for Emberfall Duels: heroes, boards, hand, banners.
import { SUITS, cardById } from "./cards.js";
import { rivalIntent } from "./engine.js";

const $ = (id) => document.getElementById(id);

export function cardElement(card, { creature = null, playable = true, selected = false } = {}) {
  const el = document.createElement("div");
  el.className = `card ${card.suit}${card.kind === "spell" ? " spell" : ""}${creature ? " creature" : ""}`;
  if (!playable) el.classList.add("unplayable");
  if (selected) el.classList.add("selected");
  const atk = creature ? creature.atk : card.atk;
  const life = creature ? creature.life : card.life;
  const hurt = creature && creature.life < creature.maxLife;
  el.innerHTML = `
    ${creature ? "" : `<div class="cost"><b>${card.cost}</b></div>`}
    <div class="suitmark" title="${SUITS[card.suit].name}">${SUITS[card.suit].mark}</div>
    <h3>${card.name}</h3>
    <div class="art">${card.art}</div>
    <p>${card.text}</p>
    ${card.kind === "creature" ? `<div class="stats"><span class="atk">⚔ ${atk}</span><span class="life ${hurt ? "hurt" : ""}">♥ ${life}</span></div>` : `<div class="stats"><span>${SUITS[card.suit].mark} spell</span></div>`}`;
  el.title = `${card.name} — ${SUITS[card.suit].name}${card.kind === "creature" ? `, ⚔${atk} ♥${life}` : ""}. ${card.text}`;
  return el;
}

function manaPips(el, side) {
  el.innerHTML = "";
  for (let i = 0; i < side.maxMana; i++) {
    const pip = document.createElement("i");
    if (i >= side.mana) pip.className = "spent";
    el.appendChild(pip);
  }
}

// view: { selectedHand, attackerUid, targets: [{side, uid}] }
export function render(state, view, handlers) {
  $("enemy-hp").textContent = `${Math.max(0, state.enemy.hp)} ♥`;
  $("player-hp").textContent = `${Math.max(0, state.player.hp)} ♥`;
  $("deck-count").textContent = `Deck ${state.player.deck.length} · Round ${state.turn}`;
  manaPips($("enemy-mana"), state.enemy);
  manaPips($("player-mana"), state.player);
  $("turn-banner").textContent = state.winner
    ? "The duel is over"
    : state.active === "player" ? `⚔ Your turn — round ${state.turn}` : "♞ Ser Vex is thinking…";
  $("intent").textContent = state.winner ? "" : `Intent: ${rivalIntent(state)}`;
  $("end-turn-btn").disabled = state.active !== "player" || !!state.winner;

  const isTarget = (side, uid) => view.targets.some((t) => t.side === side && t.uid === uid);
  $("enemy-hero").classList.toggle("targetable", isTarget("enemy", null));
  $("player-hero").classList.toggle("targetable", isTarget("player", null));

  for (const side of ["enemy", "player"]) {
    const board = $(`${side}-board`);
    board.innerHTML = "";
    for (const creature of state[side].board) {
      const el = cardElement(cardById(creature.cardId), { creature });
      if (side === "player" && creature.ready && state.active === "player") el.classList.add("ready");
      if (side === "player" && !creature.ready) el.classList.add("tired");
      if (view.attackerUid === creature.uid) el.classList.add("attacker");
      if (isTarget(side, creature.uid)) el.classList.add("targetable");
      el.addEventListener("click", () => handlers.onCreature(side, creature.uid));
      board.appendChild(el);
    }
  }

  const hand = $("hand");
  hand.innerHTML = "";
  state.player.hand.forEach((id, i) => {
    const card = cardById(id);
    const el = cardElement(card, {
      playable: state.active === "player" && card.cost <= state.player.mana,
      selected: view.selectedHand === i,
    });
    el.style.animationDelay = `${i * 45}ms`;
    el.addEventListener("click", () => handlers.onHandCard(i));
    hand.appendChild(el);
  });

  const backs = $("enemy-hand");
  backs.innerHTML = "";
  for (let i = 0; i < state.enemy.hand.length; i++) {
    const back = document.createElement("i");
    back.textContent = "▲";
    backs.appendChild(back);
  }
}

export function setLog(html) {
  $("log").innerHTML = html;
}

let toastTimer = null;
export function toast(message) {
  const el = $("toast");
  el.textContent = message;
  el.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add("hidden"), 2400);
}

// Floating damage / heal number over a hero or creature element.
export function floatNumber(anchorEl, text, heal = false) {
  if (!anchorEl) return;
  const rect = anchorEl.getBoundingClientRect();
  const el = document.createElement("div");
  el.className = `dmg${heal ? " heal" : ""}`;
  el.textContent = text;
  el.style.left = `${rect.left + rect.width / 2 - 16}px`;
  el.style.top = `${rect.top + 6}px`;
  el.style.position = "fixed";
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1050);
}
