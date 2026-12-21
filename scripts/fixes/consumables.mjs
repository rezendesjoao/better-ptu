import { MODULE_ID } from "../constants.mjs";
import { setting } from "../settings.mjs";

/** Palavras-chave do PTR para o que acaba ao ser usado. */
const SINGLE_USE = ["Medicine", "Herbal", "Berry", "Food", "Snack", "Refreshment", "Chef", "Vitamin", "X-Item", "Sci-Fi Drug", "Weather Clay"];
/** Estes ficam com o Pokémon, mesmo quando também são ervas. */
const KEPT = "Held Item";

/** O PTR usa o item sem descontar da mochila; aqui cada uso gasta uma unidade. */
export function registerConsumables() {
  Hooks.on("preCreateChatMessage", spend);
}

function spend(message) {
  const { context, origin } = message.flags?.ptu ?? {};
  if (context?.type !== "usage" || !setting("consumeItems")) return;
  const item = fromUuidSync(origin?.item ?? "");
  if (!item?.isOwner || !isSingleUse(item)) return;
  const quantity = Number(item.system.quantity) || 0;
  if (quantity <= 0) {
    ui.notifications.warn(game.i18n.format("BPTU.Bag.empty", { name: item.name }));
    return false;
  }
  message.updateSource({ [`flags.${MODULE_ID}.spent`]: { left: quantity - 1, isReturned: false } });
  item.update({ "system.quantity": quantity - 1 });
}

function isSingleUse(item) {
  const keywords = item.system.keywords ?? [];
  return item.type === "item" && !keywords.includes(KEPT) && keywords.some(keyword => SINGLE_USE.includes(keyword));
}

/**
 * Devolve para a mochila o item gasto por uma mensagem, quando o uso não valeu.
 * @param {ChatMessage} message
 */
export async function giveBack(message) {
  const item = fromUuidSync(message.flags?.ptu?.origin?.item ?? "");
  if (!item || message.getFlag(MODULE_ID, "spent")?.isReturned) return;
  await message.update({ [`flags.${MODULE_ID}.spent.isReturned`]: true });
  await item.update({ "system.quantity": (Number(item.system.quantity) || 0) + 1 });
}
