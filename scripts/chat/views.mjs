import { visibleName } from "../view/actor.mjs";
import { findItem, itemView, moveView } from "../view/items.mjs";
import { plainText } from "../view/text.mjs";
import { effectivenessAgainst, formatMultiplier, typeView } from "../view/types.mjs";

const TYPE_IN_IMAGE = /types2\/(\w+?)IC/;

const contextOf = message => message.flags?.ptu?.context ?? {};
const uuidOf = value => (typeof value === "string" ? fromUuidSync(value) : null);

/** Item que gerou a mensagem, inclusive os ataques básicos, que não existem como item. */
export function itemOf(message) {
  const { attack, origin } = message.flags?.ptu ?? {};
  const actor = uuidOf(attack?.actor);
  return (actor && attack?.id ? findItem(actor, attack.id) : null) ?? uuidOf(origin?.item) ?? (origin?.type ? uuidOf(origin.uuid) : null);
}

/**
 * Golpe de uma mensagem. Se o golpe já saiu da ficha, sobra o que está escrito na própria mensagem.
 * @param {ChatMessage} message
 * @param {HTMLElement} html
 */
export function moveOf(message, html) {
  const item = itemOf(message);
  if (item?.type === "move") return moveView(item);
  const [, type] = TYPE_IN_IMAGE.exec(html.querySelector(".type-category")?.innerHTML ?? "") ?? [];
  return { name: html.querySelector(".header-bar .action")?.textContent ?? "", type: typeView(type), category: null, keywords: [], range: [], effect: "" };
}

/** Etiquetas de um golpe ou item: frequência, alcance e palavras-chave. */
export const tagsOf = view => [view.usage?.label, ...(view.range ?? []), ...(view.keywords ?? [])].filter(Boolean);

/** Efeito de um golpe ou item em texto corrido. */
export const effectOf = view => plainText(view.effect);

/**
 * Números de uma rolagem.
 * @param {Roll} roll
 * @param {object[]} [modifiers] Modificadores guardados pelo PTR na mensagem
 */
export function rollView(roll, modifiers = []) {
  const dice = roll.dice.flatMap(die => die.results.filter(result => result.active).map(({ result }) => ({ faces: die.faces, value: result, isMax: result === die.faces })));
  const natural = dice.length === 1 && dice[0].faces === 20 ? dice[0].value : null;
  const applied = modifiers.filter(({ enabled, modifier }) => enabled && modifier !== 0);
  return {
    total: Math.round(roll.total * 100) / 100,
    formula: roll.formula,
    natural,
    isBest: natural === 20,
    isWorst: natural === 1,
    dice,
    details: detailsHtml(roll, applied),
    warnings: applied.filter(({ modifier }) => modifier === null).map(({ label }) => label)
  };
}

function detailsHtml(roll, modifiers) {
  const line = (label, value) => `<li><span>${foundry.utils.escapeHTML(String(label))}</span><b>${foundry.utils.escapeHTML(String(value))}</b></li>`;
  const dice = roll.dice.map(die => line(die.formula, die.results.map(({ result }) => result).join(" + ")));
  const bonuses = modifiers.filter(({ modifier }) => modifier !== null).map(({ label, modifier }) => line(label, `${modifier > 0 ? "+" : "−"}${Math.abs(modifier)}`));
  return `<ul class="bptu-origins">${[...dice, ...bonuses].join("")}</ul>`;
}

/**
 * Alvos de uma mensagem, sem mostrar o que o PTR esconde deste usuário.
 * @param {ChatMessage} message
 */
export function targetViews(message) {
  const { targets = [], outcomes } = contextOf(message);
  return targets.flatMap(target => {
    const token = uuidOf(target.token);
    const actor = token?.actor ?? uuidOf(target.actor);
    if (!actor) return [];
    const difficulty = target.dc?.value ?? target.dc;
    return {
      actor,
      tokenId: token?.id ?? null,
      uuid: actor.uuid,
      img: actor.img,
      name: visibleName(actor, token),
      isPrivate: actor.isPrivate,
      difficulty: actor.isPrivate ? "?" : difficulty ?? null,
      outcome: outcomes?.[token?.id] ?? outcomes?.[target.token] ?? target.outcome ?? null
    };
  });
}

/** Efetividade do golpe contra um alvo, se a mesa mostra isso. */
export function matchupOf(target, move) {
  if (!game.settings.get("ptu", "metagame.showTypeEffectiveness")) return null;
  const { value, tier } = effectivenessAgainst(target.actor, move.type.name);
  return tier === "neutral" ? null : { tier, times: `×${formatMultiplier(value)}`, label: game.i18n.localize(`BPTU.Effect.${tier}`) };
}

/**
 * Dano que o alvo deve levar depois da defesa e do tipo, só para quem controla o alvo.
 * A conta é a do PTR, sem os efeitos que só valem na hora de aplicar; por isso o cartão mostra "cerca de".
 * @param {ChatMessage} message
 * @param {object} target
 */
export function expectedDamage(message, { actor, outcome }) {
  const item = itemOf(message);
  if (!item || !actor.isOwner || !actor.applyIWR) return null;
  const roll = message.rolls[outcome === "crit-hit" ? 1 : 0] ?? message.rolls[0];
  const kind = item.system.category === "Physical" ? "physical" : "special";
  const { stats, modifiers } = actor.system;
  const defense = kind === "physical" ? stats.def.total : stats.spdef.total;
  const reduced = Math.max(roll.total - defense - (modifiers.damageReduction?.[kind]?.total ?? 0), 0);
  const options = new Set([...(contextOf(message).options ?? []).filter(option => !/^(?:self|target):/.test(option)), ...actor.getSelfRollOptions()]);
  const { finalDamage } = actor.applyIWR({ actor, damage: { total: roll.total, totalCritImmune: roll.critImmuneTotal, reduced }, item, effectiveness: 1, rollOptions: options });
  return Number.isFinite(finalDamage) ? finalDamage : null;
}

/** Cartão de um item usado ou mostrado no chat. */
export function usedItemView(message, html) {
  const item = itemOf(message);
  if (item?.type === "move") return { ...moveView(item), isMove: true };
  if (item) return itemView(item);
  return { name: html.querySelector(".header-bar .action")?.textContent ?? "", img: html.querySelector(".header-bar .item-img")?.src ?? null, keywords: [], effect: html.querySelector(".item-to-chat")?.textContent ?? "" };
}

export { contextOf, uuidOf };
