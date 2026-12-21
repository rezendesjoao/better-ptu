import { MODULE_ID } from "../constants.mjs";
import { setting } from "../settings.mjs";
import { loadTrainerRules, pendingChoices } from "./rules.mjs";
import { openWizard } from "./wizard.mjs";

const DEFAULT_CAP = 50;
/** Marca o nível dado enquanto o jogador estava fora, para a escolha esperar por ele. */
const WAITING_FLAG = "hasNewLevel";

/** Nível de cada treinador na última atualização, para saber quando ele sobe. */
const levels = new Map();

const isTrainer = actor => actor.type === "character";
const remember = actor => isTrainer(actor) && levels.set(actor.id, actor.system.level.current);

/** Avisa o jogador quando o treinador dele sobe de nível, não importa por onde o nível foi dado. */
export function registerLevels() {
  Hooks.on("createActor", remember);
  Hooks.on("updateActor", afterUpdate);
}

/** Carrega as regras de nível, que as fichas usam para contar o que falta, anota o nível de todos e retoma as escolhas de quem subiu enquanto estava fora. */
export async function resumeLevelUps() {
  await loadTrainerRules();
  game.actors.forEach(remember);
  if (game.user.isGM) return;
  const waiting = game.actors.filter(actor => isTrainer(actor) && actor.getFlag(MODULE_ID, WAITING_FLAG) && choosersOf(actor).includes(game.user));
  for (const actor of waiting) {
    await actor.unsetFlag(MODULE_ID, WAITING_FLAG);
    await invite(actor);
  }
}

/** Escolhas de nível que faltam. O inicial não conta: ele é da criação da ficha. */
export function choicesLeft(actor) {
  const { starter: _starter, ...choices } = pendingChoices(actor);
  return Object.values(choices).reduce((total, count) => total + count, 0);
}

/** O nível mais alto da regra de avanço usada no mundo. */
const levelCap = () => CONFIG.PTU.data.trainerProgressions[game.settings.get("ptu", "variant.trainerAdvancement")]?.cap ?? DEFAULT_CAP;

export const canGainLevel = actor => actor.system.level.current < levelCap();
export const canLoseLevel = actor => actor.system.level.current > 1 && Number(actor._source.system.level.milestones) > 0;

/**
 * Dá ou tira níveis de um treinador. O HP atual acompanha a mudança do máximo, como nos Pokémon.
 * @param {Actor} actor
 * @param {number} change
 */
export async function changeLevel(actor, change) {
  if (!game.user.isGM || !(change > 0 ? canGainLevel(actor) : canLoseLevel(actor))) return;
  const { value, max } = actor.system.health;
  await actor.update({ "system.level.milestones": Math.max((Number(actor._source.system.level.milestones) || 0) + change, 0) });
  const adjusted = Math.clamp(value + actor.system.health.max - max, 0, actor.system.health.max);
  if (value > 0 && adjusted !== value) await actor.update({ "system.health.value": adjusted });
}

/** Quem escolhe por um treinador: quem joga com ele ou, na falta, um dono que não joga com outro. */
export function choosersOf(actor) {
  const owners = game.users.filter(user => !user.isGM && actor.testUserPermission(user, "OWNER"));
  const assigned = owners.filter(user => user.character === actor);
  if (assigned.length) return assigned;
  const free = owners.filter(user => !user.character);
  return free.length ? free : owners;
}

function afterUpdate(actor, _changes, _options, userId) {
  if (!isTrainer(actor)) return;
  const level = actor.system.level.current;
  const before = levels.get(actor.id) ?? level;
  levels.set(actor.id, level);
  if (level <= before) return;
  const choosers = choosersOf(actor);
  const present = choosers.find(user => user.active);
  if (present === game.user) invite(actor);
  else if (!present && choosers.length && userId === game.user.id) actor.setFlag(MODULE_ID, WAITING_FLAG, true);
}

async function invite(actor) {
  ui.notifications.info(game.i18n.format("BPTU.Level.reached", { name: actor.name, level: actor.system.level.current }));
  if (setting("guidedTrainerLevel") && choicesLeft(actor) > 0) await openWizard(actor);
}
