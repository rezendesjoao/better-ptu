import { SYSTEM_STATIC } from "../constants.mjs";

const localizedOr = (key, fallback) => (game.i18n.has(key) ? game.i18n.localize(key) : fallback);

/**
 * Dados de exibição de um tipo elemental.
 * @param {string} type
 */
export function typeView(type) {
  const name = type || "Untyped";
  const images = CONFIG.PTU.data.typeEffectiveness[name]?.images;
  return {
    id: name.toLowerCase(),
    name,
    label: localizedOr(`BPTU.Type.${name}`, name),
    icon: images?.icon ?? `${SYSTEM_STATIC}/css/images/types2/UntypedIC_Icon.png`
  };
}

/** Os tipos de um ator, prontos para exibir. Treinadores não têm tipo. */
export const actorTypes = actor => (actor.types ?? []).filter(type => type && type !== "Untyped").map(typeView);

/**
 * Multiplicador real de um golpe contra um ator, com o rótulo dos jogos.
 * @param {Actor} actor
 * @param {string} type
 */
export function effectivenessAgainst(actor, type) {
  const value = actor?.iwr?.getRealValue?.(type) ?? 1;
  return { value, tier: effectivenessTier(value) };
}

/** Nome da faixa de efetividade de um multiplicador. */
export function effectivenessTier(value) {
  if (value === 0) return "immune";
  if (value < 1) return "resisted";
  if (value === 1) return "neutral";
  return value >= 2 ? "ultra" : "super";
}

/**
 * Agrupa todos os tipos pelas defesas do ator.
 * @param {Actor} actor
 */
export function matchupView(actor) {
  const groups = { weak: [], resist: [], immune: [] };
  const known = new Map(Object.keys(CONFIG.PTU.data.typeEffectiveness).map(name => [name.toLowerCase(), name]));
  const iwr = actor.iwr;
  for (const [id, raw] of Object.entries(iwr.all)) {
    if (raw === 1 || !known.has(id)) continue;
    const value = iwr.getRealValue(id);
    const entry = { ...typeView(known.get(id)), value, times: `×${formatMultiplier(value)}` };
    if (value === 0) groups.immune.push(entry);
    else if (value > 1) groups.weak.push(entry);
    else groups.resist.push(entry);
  }
  groups.weak.sort((a, b) => b.value - a.value);
  groups.resist.sort((a, b) => a.value - b.value);
  return groups;
}

/** Multiplicador em texto curto, com frações para as resistências. */
export function formatMultiplier(value) {
  const fractions = { 0.5: "½", 0.25: "¼", 0.125: "⅛" };
  return fractions[value] ?? String(Math.round(value * 100) / 100).replace(".", ",");
}
