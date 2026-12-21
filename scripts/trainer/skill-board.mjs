import { skillGroups } from "../view/skills.mjs";
import { BACKGROUNDS, backgroundOf } from "./backgrounds.mjs";
import { hasStartingLimits, SKILL_EDGES } from "./rules.mjs";

const HIGHEST_RANK = 6;

const edgePath = skill => `system.skills.${skill}.value.mod`;
const raises = (item, skill) => item._source.system.rules.some(rule => rule.key === "ChoiceSet" && rule.selection === edgePath(skill));

/** Edges que só servem para subir uma perícia. */
export const isSkillEdge = item => SKILL_EDGES.some(name => item.name.startsWith(name));

/** A última Edge que subiu uma perícia, para poder voltar atrás. */
export const edgeThatRaised = (actor, skill) => actor.itemTypes.edge.findLast(item => isSkillEdge(item) && raises(item, skill));

/**
 * O quadro de perícias: o que o próximo clique faz e a situação de cada uma.
 * @param {Actor} actor
 * @param {{rankUps: object[], edgesLeft: number, chosenSlot: string|null}} state
 */
export function skillBoard(actor, { rankUps, edgesLeft, chosenSlot }) {
  const background = backgroundOf(actor);
  const slot = background.find(entry => entry.id === chosenSlot && !entry.skill) ?? background.find(entry => !entry.skill) ?? null;
  const isStarting = hasStartingLimits(actor);
  const upgrades = new Map(rankUps.map(entry => [entry.key, entry]));
  const groups = skillGroups(actor).map(group => ({
    ...group,
    skills: group.skills.map(skill => skillRow(skill, { actor, background, upgrade: upgrades.get(skill.key), edgesLeft, isStarting }))
  }));
  const labels = new Map(groups.flatMap(group => group.skills).map(skill => [skill.key, skill.label]));
  return {
    groups,
    slots: background.map(entry => ({ ...entry, isCurrent: entry.id === slot?.id, skillLabel: labels.get(entry.skill), rankLabel: rankLabel(entry.rank) })),
    prompt: game.i18n.localize(`BPTU.Wizard.pick.${slot?.rank ?? (edgesLeft > 0 ? "edges" : "done")}`),
    isAssigning: !!slot,
    presets: BACKGROUNDS.map(preset => presetView(preset, { labels, background })),
    edgesLeft
  };
}

const rankLabel = rank => game.i18n.localize(`PTU.Skill${rank.capitalize()}`);

function presetView({ id, adept, novice, pathetic }, { labels, background }) {
  const lowered = background.filter(entry => entry.rank === "pathetic").map(entry => entry.skill);
  return {
    id,
    name: game.i18n.localize(`BPTU.Preset.${id}.name`),
    text: game.i18n.localize(`BPTU.Preset.${id}.text`),
    up: [adept, novice].map(key => labels.get(key)).join(", "),
    down: pathetic.map(key => labels.get(key)).join(", "),
    isCurrent: background[0].skill === adept && background[1].skill === novice && pathetic.every(key => lowered.includes(key))
  };
}

function skillRow(skill, { actor, background, upgrade, edgesLeft, isStarting }) {
  const slot = background.find(entry => entry.skill === skill.key);
  // O livro não deixa gastar Edges para recuperar, na criação, uma perícia que o antecedente baixou.
  const isBlocked = isStarting && slot?.rank === "pathetic";
  return {
    ...skill,
    slot: slot?.rank ?? null,
    hint: game.i18n.localize(`BPTU.SkillHint.${skill.key}`),
    pips: Array.from({ length: HIGHEST_RANK }, (_empty, i) => i < skill.dice),
    canRaise: edgesLeft > 0 && !!upgrade && !upgrade.maxed && !upgrade.unavailable && !isBlocked,
    canLower: !!edgeThatRaised(actor, skill.key),
    raiseTip: raiseTip({ isBlocked, edgesLeft, upgrade })
  };
}

function raiseTip({ isBlocked, edgesLeft, upgrade }) {
  if (isBlocked) return game.i18n.localize("BPTU.Wizard.raise.blocked");
  if (upgrade?.levelLocked) return game.i18n.format("BPTU.Wizard.raise.level", { level: upgrade.unlockLevel });
  return game.i18n.localize(edgesLeft > 0 ? "BPTU.Wizard.raise.spend" : "BPTU.Wizard.raise.none");
}
