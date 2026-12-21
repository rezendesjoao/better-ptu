const PACK = "ptu.items";
/** O que o livro sugere para quem está começando: Pokébolas, remédios e o básico de viagem. */
const SHELVES = [
  { id: "balls", names: ["Basic Ball", "Great Ball", "Heal Ball", "Lure Ball"] },
  { id: "medicine", names: ["Potion", "Super Potion", "Antidote", "Burn Heal", "Ice Heal", "Paralyze Heal", "Awakening", "Oran Berry", "Revive"] },
  { id: "travel", names: ["First Aid Kit", "Bandages", "Repel", "Sleeping Bag", "Lighter", "Old Rod", "Honey"] }
];
const POKEDEX = "Pokédex";

let shelves = null;

const stockIndex = () => game.packs.get(PACK).getIndex({ fields: ["system.cost"] });

async function stock() {
  if (shelves) return shelves;
  const index = await stockIndex();
  shelves = SHELVES.map(({ id, names }) => ({
    id,
    items: names.map(name => index.getName(name)).filter(Boolean).map(({ uuid, name, img, system }) => ({ uuid, name, img, cost: Number(system.cost) || 0 }))
  }));
  return shelves;
}

/**
 * Dados do passo de compras.
 * @param {Actor} actor
 * @param {Map<string, number>} cart
 */
export async function shopView(actor, cart) {
  const money = Number(actor.system.money) || 0;
  const all = await stock();
  const total = all.flatMap(shelf => shelf.items).reduce((sum, item) => sum + item.cost * (cart.get(item.uuid) ?? 0), 0);
  return {
    money,
    total,
    change: money - total,
    shelves: all.map(({ id, items }) => ({
      label: game.i18n.localize(`BPTU.Shop.${id}`),
      items: items.map(item => ({ ...item, count: cart.get(item.uuid) ?? 0, canAdd: item.cost <= money - total }))
    })),
    bag: [...actor.itemTypes.item, ...(actor.itemTypes.pokeball ?? [])].map(item => ({ name: item.name, img: item.img, quantity: Number(item.system.quantity) || 0 }))
  };
}

/** Compra o carrinho: soma ao que já está na mochila e desconta o dinheiro. */
export async function buyCart(actor, cart) {
  const { total, change } = await shopView(actor, cart);
  if (!total || change < 0) return;
  await actor.update({ "system.money": change });
  for (const [uuid, quantity] of cart) if (quantity > 0) await addToBag(actor, uuid, quantity);
}

async function addToBag(actor, uuid, quantity) {
  const source = await fromUuid(uuid);
  const owned = actor.items.find(item => item.type === source.type && item.name === source.name);
  if (owned) return owned.update({ "system.quantity": (Number(owned.system.quantity) || 0) + quantity });
  return actor.createEmbeddedDocuments("Item", [foundry.utils.mergeObject(source.toObject(), { system: { quantity } })]);
}

/** O livro recomenda que todo treinador comece com uma Pokédex. */
export async function givePokedex(actor) {
  if (actor.items.some(item => item.name === POKEDEX)) return;
  const entry = (await stockIndex()).getName(POKEDEX);
  if (entry) await addToBag(actor, entry.uuid, 1);
}
