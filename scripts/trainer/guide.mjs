import { countText } from "../view/text.mjs";
import { pendingChoices } from "./rules.mjs";

/**
 * O que falta para a ficha do treinador ficar pronta. Cada linha abre o assistente no passo certo.
 * @param {Actor} actor
 */
export function creationSteps(actor) {
  if (!actor.isOwner) return [];
  return Object.entries(pendingChoices(actor))
    .filter(([_id, count]) => count > 0)
    .map(([id, count]) => ({ id, title: countText(`BPTU.Guide.${id}.title`, count), text: game.i18n.localize(`BPTU.Guide.${id}.text`) }));
}
