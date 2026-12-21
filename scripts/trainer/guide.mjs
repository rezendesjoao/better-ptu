import { partyOf } from "../party/party.mjs";
import { countText } from "../view/text.mjs";

/** Dados acima disto só vêm do histórico ou de Edges; ninguém começa com eles. */
const UNTRAINED_RANK = 2;

/**
 * O que falta para a ficha do treinador ficar pronta, com o atalho de cada passo.
 * @param {Actor} actor
 */
export function creationSteps(actor) {
  if (!actor.isOwner) return [];
  const { system } = actor;
  const steps = [
    { id: "background", isDone: hasTrainedSkill(system.skills), action: "tab", tab: "details" },
    { id: "edges", isDone: system.edges.total >= system.edges.max, count: system.edges.max - system.edges.total, action: "browse", tab: "edges" },
    { id: "features", isDone: system.feats.total >= system.feats.max, count: system.feats.max - system.feats.total, action: "browse", tab: "feats" },
    { id: "stats", isDone: system.levelUpPoints <= 0, count: system.levelUpPoints },
    { id: "starter", isDone: partyOf(actor).length > 0, action: "pickStarter" }
  ];
  return steps
    .filter(step => !step.isDone)
    .map(step => ({
      ...step,
      title: step.count ? countText(`BPTU.Guide.${step.id}.title`, step.count) : game.i18n.localize(`BPTU.Guide.${step.id}.title`),
      text: game.i18n.localize(`BPTU.Guide.${step.id}.text`),
      button: step.action ? game.i18n.localize(`BPTU.Guide.${step.id}.button`) : null
    }));
}

const hasTrainedSkill = skills => Object.values(skills).some(skill => Number(skill.value?.total) > UNTRAINED_RANK);
