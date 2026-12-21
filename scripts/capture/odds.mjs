import { levelFromPredicate } from "../view/species.mjs";

const BASE_RATE = 100;
const PERSISTENT_BONUS = 15;
const VOLATILE_BONUS = 8;
const INJURY_BONUS = 5;
const SHINY_PENALTY = 10;
const LEGENDARY_PENALTY = 30;
const STAGE_WEIGHT = 2;
const EVOLUTION_WEIGHT = 5;
const LEVEL_WEIGHT = { "data-revamp": 2, "short-track": 2, "long-track": 0.5 };

/** Bônus da vida atual, medida contra o HP sem ferimentos. */
function healthBonus({ value, totalPercent }) {
  if (Number(value) === 1) return 30;
  if (totalPercent > 75) return -30;
  if (totalPercent >= 50) return -15;
  return totalPercent >= 25 ? 0 : 15;
}

/** Quantas evoluções ainda faltam para a espécie. */
function evolutionsLeft(pokemon) {
  const stages = pokemon.species?.system.evolutions ?? [];
  const levelOf = stage => levelFromPredicate(stage.predicate) ?? 0;
  const current = stages.find(stage => stage.slug === pokemon.species.slug);
  if (stages.length < 2 || !current) return 0;
  return new Set(stages.map(levelOf).filter(level => level > levelOf(current))).size;
}

/**
 * Taxa de captura de um Pokémon, com as mesmas contas que o PTR faz na rolagem.
 * @param {Actor} pokemon
 */
export function captureRate(pokemon) {
  const { level, health, shiny, stats } = pokemon.system;
  const conditions = [...pokemon.conditions].reduce((sum, condition) => sum + (condition.persistent ? PERSISTENT_BONUS : VOLATILE_BONUS), 0);
  const stages = Object.values(stats).reduce((sum, stat) => sum - (Number(stat.stage?.total) || 0) * STAGE_WEIGHT, 0);
  return (
    BASE_RATE -
    level.current * 2 +
    healthBonus(health) +
    evolutionsLeft(pokemon) * EVOLUTION_WEIGHT +
    conditions +
    (Number(health.injuries) || 0) * INJURY_BONUS +
    stages -
    (shiny ? SHINY_PENALTY : 0) -
    (pokemon.legendary ? LEGENDARY_PENALTY : 0)
  );
}

/**
 * Chance, em porcentagem, de a Pokébola segurar o Pokémon depois de acertar. Um 100 natural sempre captura.
 * Bônus condicionais da Pokébola entram só na rolagem.
 * @param {Actor} trainer
 * @param {Item} ball
 * @param {Actor} pokemon
 */
export function captureChance(trainer, ball, pokemon) {
  if (pokemon.system.health.value <= 0) return 0;
  const weight = LEVEL_WEIGHT[game.settings.get("ptu", "variant.trainerAdvancement")] ?? 1;
  const rollModifier = -weight * trainer.system.level.current + (Number(ball.modifier) || 0);
  return Math.clamp(Math.floor(captureRate(pokemon) - rollModifier), 1, 100);
}
