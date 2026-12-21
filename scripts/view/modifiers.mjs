import { STAT_ORDER } from "../constants.mjs";

const FIELDS = [
  ["initiative", "acBonus", "critRange", "effectRange", "saveChecks", "skillBonus", "statPoints"],
  ["evasion.physical", "evasion.special", "evasion.speed"],
  ["damageBonus.physical", "damageBonus.special", "damageReduction.physical", "damageReduction.special"],
  ["baseStats.hp", "baseStats.atk", "baseStats.def", "baseStats.spatk", "baseStats.spdef", "baseStats.spd"]
];
const GROUPS = ["general", "evasion", "damage", "baseStats"];

/**
 * Bônus manuais da ficha, agrupados por assunto.
 * @param {Actor} actor
 */
export function modifierGroups(actor) {
  const groups = GROUPS.map((group, i) => ({ group, fields: FIELDS[i].map(path => modifierView(actor, path)).filter(Boolean) }));
  groups.splice(1, 0, { group: "stats", fields: STAT_ORDER.map(key => statBonusView(actor, key)) });
  return groups.map(entry => ({ ...entry, label: game.i18n.localize(`BPTU.Modifier.${entry.group}`) }));
}

function statBonusView(actor, key) {
  const { mod } = actor.system.stats[key];
  return {
    path: `system.stats.${key}.mod.value`,
    origins: `system.stats.${key}.mod.mod`,
    label: game.i18n.localize(`BPTU.Stat.${key}`),
    value: Number(mod?.value) || 0,
    automatic: signed(Number(mod?.mod) || 0)
  };
}

const signed = number => (number ? `${number > 0 ? "+" : "−"}${Math.abs(number)}` : null);

function modifierView(actor, path) {
  const modifier = foundry.utils.getProperty(actor.system.modifiers, path);
  if (!modifier) return null;
  return {
    path: `system.modifiers.${path}.value`,
    origins: `system.modifiers.${path}.mod`,
    label: game.i18n.localize(`BPTU.Modifier.${path.replaceAll(".", "_")}`),
    value: Number(modifier.value) || 0,
    automatic: signed(Number(modifier.mod) || 0)
  };
}
