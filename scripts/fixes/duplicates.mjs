import { setting } from "../settings.mjs";

/** Duas pessoas, ou duas abas da mesma, podem pôr a mesma condição ao mesmo tempo. Quem criou a cópia tira a dela. */
export function registerDuplicateGuard() {
  Hooks.on("createItem", async (item, _options, userId) => {
    if (item.type !== "condition" || !item.actor || userId !== game.user.id || !setting("removeDuplicates")) return;
    const twin = item.actor.items.find(other => other !== item && other.type === "condition" && other.slug === item.slug);
    // A outra aba da mesma pessoa pode ter apagado primeiro.
    if (twin) await item.delete().catch(() => null);
  });
}
