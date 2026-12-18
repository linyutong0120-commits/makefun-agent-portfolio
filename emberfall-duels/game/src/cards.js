// The card pool of Emberfall Duels: four suits, each with its own trick.
// ▲ Ember burns, ● Tide heals and draws, ◆ Thorn guards, ■ Storm strikes swift.

export const SUITS = {
  ember: { mark: "▲", name: "Ember" },
  tide: { mark: "●", name: "Tide" },
  thorn: { mark: "◆", name: "Thorn" },
  storm: { mark: "■", name: "Storm" },
};

// kind: "creature" (atk/life, optional guard/swift) or "spell" (effect).
// effect: { damage, heal, draw, target: "any" | "enemy" | "ally" | "none" }
export const CARDS = [
  { id: "cinder-imp", name: "Cinder Imp", suit: "ember", cost: 1, kind: "creature", atk: 2, life: 1, art: "♨", text: "Small, loud, flammable." },
  { id: "ember-fox", name: "Ember Fox", suit: "ember", cost: 2, kind: "creature", atk: 3, life: 2, art: "🦊", text: "It steals warmth and shoes." },
  { id: "ash-golem", name: "Ash Golem", suit: "ember", cost: 4, kind: "creature", atk: 4, life: 5, art: "♟", text: "Built from a burned library." },
  { id: "pyre-dragon", name: "Pyre Dragon", suit: "ember", cost: 7, kind: "creature", atk: 8, life: 7, art: "🐉", text: "The last argument of the Ember Court." },
  { id: "spark-lance", name: "Spark Lance", suit: "ember", cost: 2, kind: "spell", art: "⚡", text: "Deal 3 damage to any target.", effect: { damage: 3, target: "any" } },
  { id: "wildfire", name: "Wildfire", suit: "ember", cost: 5, kind: "spell", art: "🔥", text: "Deal 5 damage to any target.", effect: { damage: 5, target: "any" } },

  { id: "tide-sprite", name: "Tide Sprite", suit: "tide", cost: 1, kind: "creature", atk: 1, life: 3, art: "💧", text: "Giggling in the shallows." },
  { id: "pearl-knight", name: "Pearl Knight", suit: "tide", cost: 3, kind: "creature", atk: 3, life: 4, art: "♞", text: "Her shield has never rusted." },
  { id: "deep-leviathan", name: "Deep Leviathan", suit: "tide", cost: 6, kind: "creature", atk: 6, life: 8, art: "🐙", text: "It remembers every tide." },
  { id: "healing-rain", name: "Healing Rain", suit: "tide", cost: 2, kind: "spell", art: "🌧", text: "Restore 6 ♥ to your hero.", effect: { heal: 6, target: "none" } },
  { id: "second-wind", name: "Second Wind", suit: "tide", cost: 2, kind: "spell", art: "🌀", text: "Draw 2 cards.", effect: { draw: 2, target: "none" } },
  { id: "tidal-surge", name: "Tidal Surge", suit: "tide", cost: 4, kind: "spell", art: "🌊", text: "Deal 3 damage and draw a card.", effect: { damage: 3, draw: 1, target: "any" } },

  { id: "thorn-squire", name: "Thorn Squire", suit: "thorn", cost: 1, kind: "creature", atk: 1, life: 2, guard: true, art: "🌱", text: "◆ Guard. Eager and prickly." },
  { id: "briar-bear", name: "Briar Bear", suit: "thorn", cost: 3, kind: "creature", atk: 2, life: 6, guard: true, art: "🐻", text: "◆ Guard. Hugs are not advised." },
  { id: "oak-warden", name: "Oak Warden", suit: "thorn", cost: 5, kind: "creature", atk: 4, life: 8, guard: true, art: "🌳", text: "◆ Guard. It has guarded this gate for 300 years." },
  { id: "vine-lash", name: "Vine Lash", suit: "thorn", cost: 1, kind: "spell", art: "🌿", text: "Deal 2 damage to a creature.", effect: { damage: 2, target: "creature" } },

  { id: "storm-dancer", name: "Storm Dancer", suit: "storm", cost: 2, kind: "creature", atk: 2, life: 2, swift: true, art: "💃", text: "Swift: attacks the turn it arrives." },
  { id: "gale-rider", name: "Gale Rider", suit: "storm", cost: 4, kind: "creature", atk: 5, life: 3, swift: true, art: "🦅", text: "Swift. You hear her after she lands." },
  { id: "thunder-herald", name: "Thunder Herald", suit: "storm", cost: 6, kind: "creature", atk: 7, life: 5, swift: true, art: "🌩", text: "Swift. The storm announces itself." },
  { id: "chain-lightning", name: "Chain Lightning", suit: "storm", cost: 3, kind: "spell", art: "🌩", text: "Deal 4 damage to a creature.", effect: { damage: 4, target: "creature" } },
];

export const cardById = (id) => CARDS.find((c) => c.id === id);

// A 24-card deck: two copies of the commons, one of each legend, shuffled by the engine.
export function buildDeck() {
  const ids = [];
  for (const c of CARDS) {
    ids.push(c.id);
    if (c.cost <= 4) ids.push(c.id);
  }
  return ids;
}
