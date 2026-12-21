import { MODULE_ID } from "../constants.mjs";
import { importPTR } from "../ptr.mjs";
import { partyOf } from "../party/party.mjs";
import { backgroundOf } from "./backgrounds.mjs";

/** Edges que só sobem uma perícia; o assistente as usa no passo das perícias. */
export const SKILL_EDGES = ["Basic Skills", "Adept Skills", "Expert Skills", "Master Skills", "Virtuoso"];

const UNTRAINED_RANK = 2;

let ptr = null;

/** As contas de nível e de pré-requisitos do treinador, direto do PTR. */
export async function loadTrainerRules() {
  if (ptr) return ptr;
  const [{ TrainerLevelUpData }, { buildActorPrereqContext, meetsPrereqsWithContext }] = await Promise.all([
    importPTR("module/apps/trainer-level-up/document.js"),
    importPTR("util/prereq-checker.js")
  ]);
  ptr = { TrainerLevelUpData, buildActorPrereqContext, meetsPrereqsWithContext };
  return ptr;
}

/** Um treinador que ainda não passou pelo fim do assistente. Quem começou nele continua, mesmo que o Mestre já tenha dado nível. */
export const isInCreation = actor => !actor.getFlag(MODULE_ID, "isCreated") && (actor.system.level.current === 1 || !!actor.getFlag(MODULE_ID, "gotMoney"));

/** Os limites da criação valem só para as escolhas do nível 1. */
export const hasStartingLimits = actor => isInCreation(actor) && actor.system.level.current === 1;

const hasTrainedSkill = actor => Object.values(actor.system.skills).some(skill => Number(skill.value?.total) > UNTRAINED_RANK);

/** Lugares do antecedente por preencher. Fichas antigas, com perícias postas à mão, não precisam dele. */
function missingBackground(actor) {
  const slots = backgroundOf(actor);
  const missing = slots.filter(slot => !slot.skill).length;
  return missing === slots.length && hasTrainedSkill(actor) ? 0 : missing;
}

/** Escolhas de bônus do nível que faltam. Só dá para contar depois que as regras do PTR carregam. */
const missingBonuses = actor => (ptr ? new ptr.TrainerLevelUpData(actor).pendingBonusItems.length : 0);

/**
 * Quantas escolhas faltam em cada passo.
 * @param {Actor} actor
 */
export function pendingChoices(actor) {
  const { edges, feats, levelUpPoints } = actor.system;
  return {
    skills: missingBackground(actor),
    edges: Math.max(edges.max - edges.total, 0),
    features: Math.max(feats.max - feats.total, 0) + missingBonuses(actor),
    stats: Math.max(levelUpPoints, 0),
    starter: partyOf(actor).length ? 0 : 1
  };
}
