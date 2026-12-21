/** Bolsos da mochila na ordem dos jogos, com as palavras-chave do PTR que levam um item a cada um. */
const POCKETS = [
  { id: "PokeBalls", icon: "fa-circle-dot", keywords: ["Poke Ball", "Poke Ball Case"] },
  { id: "Medical", icon: "fa-prescription-bottle-medical", keywords: ["Medicine", "Healing", "Herbal"] },
  { id: "Food", icon: "fa-apple-whole", keywords: ["Berry", "Food", "Snack", "Chef"] },
  { id: "Pokemon Items", icon: "fa-gem", keywords: ["Held Item", "Mega Stone", "Z-Crystal", "Evo. Item", "Evo. Stone", "Type Booster"] },
  { id: "Equipment", icon: "fa-shirt", keywords: ["Equipment", "Main Hand", "Off-Hand", "Head", "Body", "Accessory", "Travel", "Weapon"] },
  { id: "TMs", icon: "fa-compact-disc", keywords: ["TM"] },
  { id: "Materials", icon: "fa-hammer", keywords: ["Crafting", "Shard", "Fossil", "Treasure"] },
  { id: "Key", icon: "fa-key", keywords: [] },
  { id: "Misc", icon: "fa-box-open", keywords: [] }
];

const pocketOf = id => POCKETS.find(pocket => pocket.id === id);

/**
 * Bolso de um item: o escolhido na ficha ou, como quase todo item do PTR vem sem categoria, o das palavras-chave.
 * @param {Item} item
 * @returns {string}
 */
export function pocketId(item) {
  if (item.system.category) return item.system.category;
  if (item.type === "pokeball") return "PokeBalls";
  const keywords = new Set(item.system.keywords ?? []);
  if (keywords.has("TM")) return "TMs";
  return POCKETS.find(pocket => pocket.keywords.some(keyword => keywords.has(keyword)))?.id ?? "Misc";
}

/**
 * Agrupa os itens nos bolsos, na ordem certa.
 * @param {Item[]} items
 * @param {function(Item): object} view
 */
export function pocketViews(items, view) {
  const groups = Map.groupBy(items, pocketId);
  const rank = id => (pocketOf(id) ? POCKETS.indexOf(pocketOf(id)) : POCKETS.length);
  return [...groups]
    .sort(([a], [b]) => rank(a) - rank(b))
    .map(([id, entries]) => {
      const key = `BPTU.Bag.${id.slugify()}`;
      return { id, icon: pocketOf(id)?.icon ?? "fa-box", label: game.i18n.has(key) ? game.i18n.localize(key) : id, items: entries.map(view) };
    });
}
