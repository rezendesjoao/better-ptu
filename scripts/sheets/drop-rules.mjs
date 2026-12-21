/**
 * Aplica as regras do PTR a um item solto numa ficha: efeitos são aplicados, itens iguais somam a quantidade,
 * Features podem entrar numa classe e itens podem entrar numa mochila.
 * @param {Actor} actor
 * @param {Item} item
 * @param {DragEvent|null} event
 * @param {{sort?: function(): Promise<Item[]>|void}} [options]
 */
export async function dropItem(actor, item, event, { sort } = {}) {
  if (!actor.isOwner || !item) return null;
  if (["effect", "condition"].includes(item.type)) return applyEffect(actor, item);
  const target = actor.items.get(event?.target?.closest("[data-item-id]")?.dataset.itemId);
  const category = event?.target?.closest("[data-category]")?.dataset.category;
  if (item.parent?.uuid === actor.uuid) return moveOwnItem(actor, item, { target, category, sort });
  if (await stackItem(actor, item)) return null;
  const data = item.toObject();
  if (category && ["item", "pokeball"].includes(item.type)) data.system.category = category;
  const [created] = await actor.createEmbeddedDocuments("Item", [data]);
  return created ?? null;
}

async function applyEffect(actor, item) {
  if (item.parent?.uuid === actor.uuid) return null;
  if (typeof item.apply === "function") await item.apply([actor]);
  else await actor.createEmbeddedDocuments("Item", [item.toObject()]);
  ui.notifications.info(game.i18n.format("BPTU.Item.applied", { item: item.name, actor: actor.name }));
  return item;
}

/** Soma a quantidade quando o ator já tem um item igual que empilha. */
async function stackItem(actor, item) {
  const existing = actor.getStackableItem(item.toObject());
  if (!existing) return false;
  const added = Number(item.system.quantity) > 0 ? Number(item.system.quantity) : 1;
  await existing.update({ "system.quantity": (Number(existing.system.quantity) || 0) + added });
  return true;
}

async function moveOwnItem(actor, item, { target, category, sort }) {
  if (item.type === "feat" && target?.type === "feat") await moveFeature(item, target);
  if (item.type === "item" && target) await moveIntoContainer(actor, item, target);
  if (category && ["item", "pokeball"].includes(item.type) && item.system.category !== category) await item.update({ "system.category": category });
  await sort?.();
  return item;
}

async function moveFeature(item, target) {
  if (item.isGranted) return;
  if (target.isClass && item.system.class !== target.name) await item.update({ "system.class": target.name });
  else if (!target.isClass && item.system.class) await item.update({ "system.class": null });
}

async function moveIntoContainer(actor, item, target) {
  const parent = target.isContainer ? target : actor.items.get(target.grantedBy?.id);
  const container = parent?.isContainer ? parent : null;
  const current = item.flags?.ptu?.grantedBy?.id;
  if (container && !item.isGranted && current !== container.id && item !== container) {
    await item.update({ "flags.ptu.grantedBy": { id: container.id, onDelete: "detach" } });
  } else if (current && !container) await item.update({ "flags.ptu.-=grantedBy": null });
}
