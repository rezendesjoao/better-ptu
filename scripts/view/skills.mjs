import { SKILL_ICONS } from "../constants.mjs";

const GROUPS = ["body", "mind", "spirit"];
const MOST_DICE = 6;

/**
 * Perícias de um ator com os dados que rolam.
 * @param {Actor} actor
 */
export function skillViews(actor) {
  return Object.entries(actor.system.skills).map(([key, skill]) => {
    const dice = Math.clamp(Number(skill.value?.total) || 1, 1, MOST_DICE);
    const bonus = Number(skill.modifier?.total) || 0;
    return {
      key,
      icon: SKILL_ICONS[key] ?? "fa-dice",
      label: game.i18n.localize(`PTU.Skills.${key}`),
      group: skill.type,
      rank: skill.rank,
      rankLabel: game.i18n.localize(`PTU.Skill${String(skill.rank).capitalize()}`),
      dice,
      bonus,
      own: Number(skill.value?.value) || 0,
      ownBonus: Number(skill.modifier?.value) || 0,
      formula: `${dice}d6${bonus ? ` ${bonus > 0 ? "+" : "−"} ${Math.abs(bonus)}` : ""}`
    };
  });
}

/** Perícias separadas em Corpo, Mente e Espírito. */
export function skillGroups(actor) {
  const skills = skillViews(actor);
  return GROUPS.map(id => ({ id, label: game.i18n.localize(`BPTU.SkillGroup.${id}`), skills: skills.filter(skill => skill.group === id) }));
}
