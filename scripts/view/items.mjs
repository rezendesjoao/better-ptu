import { SYSTEM_STATIC } from "../constants.mjs";
import { translateText } from "../translation/texts.mjs";
import { pocketId } from "./pockets.mjs";
import { countText } from "./text.mjs";
import { effectivenessAgainst, formatMultiplier, typeView } from "./types.mjs";

const COST_ICONS = {
  standard: `${SYSTEM_STATIC}/images/icons/StandardAction.svg`,
  shift: `${SYSTEM_STATIC}/images/icons/ShiftAction.svg`,
  rapid: `${SYSTEM_STATIC}/images/icons/RapidAction.svg`,
  free: `${SYSTEM_STATIC}/images/icons/FreeAction.svg`,
  extended: `${SYSTEM_STATIC}/images/icons/ExtendedAction.svg`
};
const HIGHEST_DAMAGE_BASE = 28;
/** Só o que se veste ou se segura tem o botão de equipar. */
const WEARABLE_POCKETS = ["Equipment", "Pokemon Items"];

/** Identificador com que o PTR acha o item, inclusive os que só existem na memória. */
export const itemKey = item => item.id ?? item.realId;

/** Acha um item do ator, seja ele guardado, sintético ou um ataque preparado. */
export const findItem = (actor, key) =>
  actor.items.get(key) ?? actor.phantomItems?.get(key) ?? actor.attacks?.get(key) ?? null;

/** Custos de ação de um item. */
export function costViews(item) {
  const cost = item.system.actionCost ?? {};
  return Object.keys(COST_ICONS)
    .filter(key => cost[key])
    .map(key => ({ key, icon: foundry.utils.getRoute(COST_ICONS[key]), label: game.i18n.localize(`PTU.ActionCost.${key.capitalize()}.label`) }));
}

/** Usos restantes de um item limitado, como uma lista de pontos cheios e vazios. */
export function usageView(item) {
  const frequency = item.system.frequency ?? {};
  const rule = CONFIG.PTU.data.frequencies[frequency.type];
  if (!rule) return null;
  const label = frequency.type === "custom" ? translateText(frequency.custom) : game.i18n.localize(rule.label);
  const usage = { key: frequency.type, label, isCooling: Number(item.flags?.ptu?.eot) > 0, pips: [] };
  if (!rule.limited) return usage;
  usage.max = Math.max(Number(frequency.max) || 1, 1);
  usage.left = Math.max(usage.max - (Number(item.flags?.ptu?.used) || 0), 0);
  usage.pips = Array.from({ length: usage.max }, (_empty, i) => i < usage.left);
  return usage;
}

/** Dados do dano de um golpe, com o atributo do dono já somado. */
function damageDice(move, actor) {
  const base = move.damageBase;
  if (!base) return null;
  const number = base.isFormula ? move.dbPreviewNumber : base.postStab;
  if (number === null || Number.isNaN(Number(number))) return null;
  const dice = CONFIG.PTU.data.dbData[Math.clamp(Number(number), 0, HIGHEST_DAMAGE_BASE)];
  const isPhysical = move.system.category === "Physical";
  const { stats, modifiers } = actor.system;
  const stat = isPhysical ? stats.atk.total : stats.spatk.total;
  const bonus = modifiers.damageBonus?.[isPhysical ? "physical" : "special"]?.total ?? 0;
  return { db: base.isFormula ? `${number}*` : number, isStab: base.isStab, formula: mergeFlat(dice, stat + bonus) };
}

/** Soma o bônus fixo dos dados com o do atributo: 2d6+8 e 11 viram 2d6 + 19. */
function mergeFlat(dice, bonus) {
  const [, roll, flat] = /^(\d+d\d+)(?:\+(\d+))?$/.exec(dice) ?? [];
  return roll ? `${roll} + ${(Number(flat) || 0) + bonus}` : `${dice} + ${bonus}`;
}

/** Efetividade de um golpe contra todos os alvos, quando ela é a mesma para todos. */
function targetEffectiveness(move, targets) {
  if (!targets.length || move.system.category === "Status" || !move.isDamaging) return null;
  const all = targets.map(target => effectivenessAgainst(target, move.system.type));
  if (all.some(entry => entry.value !== all[0].value)) return { tier: "mixed", label: game.i18n.localize("BPTU.Effect.mixed") };
  const { value, tier } = all[0];
  return { tier, times: `×${formatMultiplier(value)}`, label: game.i18n.localize(`BPTU.Effect.${tier}`) };
}

/**
 * Cartão de um golpe.
 * @param {Item} move
 * @param {object} [options]
 * @param {Actor[]} [options.targets]
 */
export function moveView(move, { targets = [] } = {}) {
  const type = typeView(move.system.type);
  const accuracy = Number(move.system.ac);
  return {
    key: itemKey(move) ?? move.realId,
    name: moveName(move),
    img: move.img,
    type,
    category: categoryView(move.system.category),
    accuracy: Number.isNaN(accuracy) ? null : accuracy,
    damage: damageDice(move, move.actor),
    range: splitList(translateText(move.system.range)),
    keywords: (move.system.keywords ?? []).map(keywordLabel),
    costs: costViews(move),
    usage: usageView(move),
    effect: move.system.effect ?? "",
    isRollable: move.rollable,
    isCooling: move.onCooldown ?? false,
    isPhantom: !!move.flags?.ptu?.phantom,
    isEnabled: move.enabled !== false,
    hasAutomation: !!move.hasAutomation,
    learnedFrom: learnedFrom(move),
    effectiveness: targetEffectiveness(move, targets)
  };
}

const TARGET_KEYWORD = /^Target (\d+)$/;

/** As palavras-chave são termos do sistema; só a quantidade de alvos é uma frase. */
function keywordLabel(keyword) {
  const [, count] = TARGET_KEYWORD.exec(keyword) ?? [];
  return count ? countText("BPTU.Move.targets", Number(count)) : keyword;
}

const MANEUVER_PREFIX = /^Maneuver:\s*/;

/** Qual manobra das regras é este item, ou nada se ele é um golpe. */
export const maneuverId = move => (MANEUVER_PREFIX.test(move.name) ? move.name.replace(MANEUVER_PREFIX, "").slugify() : null);

/** Nome de exibição: os ataques básicos e as manobras do PTR são regras, não golpes, então vão no idioma do cliente. */
export function moveName(move) {
  if (move.system.isStruggle) return game.i18n.localize("BPTU.Move.Struggle");
  const key = `BPTU.Maneuver.${maneuverId(move)}`;
  return game.i18n.has(key) ? game.i18n.localize(key) : move.name.replace(MANEUVER_PREFIX, "");
}

const LEARNED_ICONS = { egg: "fa-egg", tm: "fa-compact-disc", tutor: "fa-chalkboard-user", alpha: "fa-star", grant: "fa-gift" };

/** De onde veio o golpe, quando não foi por nível. */
function learnedFrom(move) {
  const source = move.learnedFrom;
  return LEARNED_ICONS[source] ? { icon: LEARNED_ICONS[source], label: game.i18n.localize(`BPTU.Learned.${source}`) } : null;
}

/** Categoria de um golpe. */
export function categoryView(category) {
  const name = category || "Status";
  return { id: name.toLowerCase(), label: game.i18n.localize(`BPTU.Category.${name}`), icon: `${SYSTEM_STATIC}/css/images/types2/${name}IC_Icon.png` };
}

const splitList = text => String(text ?? "").split(",").map(part => part.trim()).filter(Boolean);

/**
 * Cartão de um item qualquer da ficha.
 * @param {Item} item
 */
export function itemView(item) {
  const quantity = item.system.quantity;
  return {
    key: itemKey(item),
    type: item.type,
    name: item.name,
    img: item.img,
    effect: item.system.snippet || item.system.effect || "",
    keywords: item.system.keywords ?? [],
    quantity: quantity === undefined || quantity === null ? null : Number(quantity) || 0,
    price: Number(item.system.cost) || 0,
    usage: ["feat", "edge", "pokeedge", "ability", "spiritaction", "item"].includes(item.type) ? usageView(item) : null,
    costs: costViews(item),
    spiritCost: item.spiritCost ?? null,
    isClass: !!item.isClass,
    isFree: !!item.system.free,
    isPhantom: !!item.flags?.ptu?.phantom,
    isEnabled: item.enabled !== false,
    isEquippable: item.type === "item" && WEARABLE_POCKETS.includes(pocketId(item)),
    isCooling: item.onCooldown ?? false,
    hasAutomation: !!item.hasAutomation,
    grantedBy: item.grantedBy?.name ?? null,
    children: (item.grants ?? []).map(itemView)
  };
}
