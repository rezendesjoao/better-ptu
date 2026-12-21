import { MODULE_ID } from "../constants.mjs";
import { askGM, defineGMAction } from "../gm-actions.mjs";
import { ballImage } from "../view/actor.mjs";
import { trainerOf } from "./party.mjs";

const NEIGHBORS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]];

/** Token de um ator na cena aberta. */
export const tokenOnField = actor => canvas.scene?.tokens.find(token => token.actor?.id === actor.id || token.actorId === actor.id) ?? null;

defineGMAction("sendOut", async ({ actorId, sceneId, x, y }, user) => {
  const actor = game.actors.get(actorId);
  const scene = game.scenes.get(sceneId);
  if (!actor || !scene || !(user.isGM || actor.testUserPermission(user, "OWNER"))) return null;
  const trainer = trainerOf(actor);
  const source = trainer ? scene.tokens.find(token => token.actorId === trainer.id) : null;
  const disposition = source?.disposition ?? actor.prototypeToken.disposition;
  const token = await actor.getTokenDocument({ x, y, disposition });
  const [created] = await scene.createEmbeddedDocuments("Token", [token.toObject()], {
    [MODULE_ID]: { sendOut: { ball: ballImage(actor.system.pokeball), from: source ? centerOf(source) : null } }
  });
  await joinCombat(scene, created, source);
  return created.id;
});

defineGMAction("recall", async ({ tokenId, sceneId }, user) => {
  const scene = game.scenes.get(sceneId);
  const token = scene?.tokens.get(tokenId);
  if (!token || !(user.isGM || token.actor?.testUserPermission(user, "OWNER"))) return false;
  await scene.deleteEmbeddedDocuments("Token", [tokenId], { [MODULE_ID]: { recall: true } });
  return true;
});

const centerOf = token => ({ x: token.x + (token.width * token.parent.grid.size) / 2, y: token.y + (token.height * token.parent.grid.size) / 2 });

/** Quem entra no campo entra também no combate do treinador, com a iniciativa rolada. */
async function joinCombat(scene, token, trainerToken) {
  if (!game.settings.get(MODULE_ID, "joinCombat")) return;
  const combat = game.combats.find(entry => entry.started && entry.scene?.id === scene.id && entry.combatants.some(combatant => combatant.tokenId === trainerToken?.id));
  if (!combat) return;
  const [combatant] = await combat.createEmbeddedDocuments("Combatant", [{ tokenId: token.id, sceneId: scene.id, actorId: token.actorId }]);
  if (combatant) await combat.rollInitiative([combatant.id]);
}

/** Primeira casa livre em volta do treinador, ou o centro da tela. */
function freeSpot(trainer) {
  const { scene, grid } = canvas;
  const source = trainer ? tokenOnField(trainer) : null;
  if (!source) return grid.getTopLeftPoint(canvas.stage.pivot);
  const taken = new Set(scene.tokens.map(token => `${token.x},${token.y}`));
  const facing = source.disposition < 0 ? -1 : 1;
  for (const [dx, dy] of NEIGHBORS) {
    const x = source.x + dx * facing * grid.size;
    const y = source.y + dy * grid.size;
    if (!taken.has(`${x},${y}`) && canvas.dimensions.sceneRect.contains(x, y)) return { x, y };
  }
  return { x: source.x, y: source.y };
}

/**
 * Manda um Pokémon para o campo, ou só o seleciona se ele já está lá.
 * @param {Actor} pokemon
 * @param {{x: number, y: number}} [point]
 */
export async function sendOut(pokemon, point) {
  if (!canvas.ready) return void ui.notifications.warn("BPTU.Field.noScene", { localize: true });
  const present = tokenOnField(pokemon);
  if (present) return focusToken(present);
  if (pokemon.system.health.value <= 0) return void ui.notifications.warn(game.i18n.format("BPTU.Field.fainted", { name: pokemon.name }));
  const spot = point ?? freeSpot(trainerOf(pokemon));
  return askGM("sendOut", { actorId: pokemon.id, sceneId: canvas.scene.id, x: Math.round(spot.x), y: Math.round(spot.y) });
}

/** Tira o Pokémon do campo e devolve para a Pokébola. */
export async function recall(pokemon) {
  const token = tokenOnField(pokemon);
  if (token) return askGM("recall", { tokenId: token.id, sceneId: token.parent.id });
}

/** Seleciona o token e leva a vista até ele. */
export function focusToken(token) {
  token.object?.control({ releaseOthers: true });
  return canvas.animatePan({ ...centerOf(token), duration: 350 });
}
