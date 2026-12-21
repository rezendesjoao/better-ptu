import { MODULE_ID, PARTY_SIZE } from "../constants.mjs";
import { askGM, defineGMAction } from "../gm-actions.mjs";

const PARTY_FOLDER = "Party";
const BOX_FOLDER = "Box";

const membership = pokemon => pokemon.flags?.ptu?.party ?? {};
const slotOf = pokemon => pokemon.getFlag(MODULE_ID, "slot") ?? Number.MAX_SAFE_INTEGER;
const bySlot = (a, b) => slotOf(a) - slotOf(b) || a.sort - b.sort || a.name.localeCompare(b.name);
const isVisible = actor => actor.testUserPermission(game.user, "LIMITED");

/** Treinador de um Pokémon, ou o próprio ator quando ele é o treinador. */
export function trainerOf(actor) {
  if (!actor) return null;
  return actor.type === "character" ? actor : game.actors.get(membership(actor).trainer) ?? null;
}

/** Pokémon da equipe de um treinador, na ordem escolhida por ele. */
export const partyOf = trainer =>
  game.actors.filter(actor => actor.type === "pokemon" && membership(actor).trainer === trainer.id && !membership(actor).boxed && isVisible(actor)).sort(bySlot);

/** Pokémon guardados de um treinador. */
const boxedOf = trainer =>
  game.actors.filter(actor => actor.type === "pokemon" && membership(actor).trainer === trainer.id && membership(actor).boxed && isVisible(actor)).sort(bySlot);

const subfolders = trainer => (trainer.folder ? game.folders.filter(folder => folder.type === "Actor" && folder._source.folder === trainer.folder.id) : []);

/** Pasta de um nome dentro da pasta do treinador. */
const subfolder = (trainer, name) => subfolders(trainer).find(folder => folder.name === name) ?? null;

/**
 * Caixas de um treinador. Cada subpasta além da equipe é uma caixa, como o PTR já trata.
 * @param {Actor} trainer
 */
export function boxesOf(trainer) {
  const boxed = boxedOf(trainer);
  const main = subfolder(trainer, BOX_FOLDER);
  const extras = subfolders(trainer).filter(folder => ![PARTY_FOLDER, BOX_FOLDER].includes(folder.name));
  const known = new Set(extras.map(folder => folder.id));
  const boxes = [{ id: main?.id ?? "", folder: main, members: boxed.filter(actor => !known.has(actor.folder?.id)) }];
  for (const folder of extras.sort((a, b) => a.sort - b.sort)) {
    boxes.push({ id: folder.id, folder, members: boxed.filter(actor => actor.folder?.id === folder.id) });
  }
  return boxes;
}

/** Pokémon na pasta do treinador que ainda não são dele. */
export const looseOf = trainer =>
  trainer.folder ? trainer.folder.contents.filter(actor => actor.type === "pokemon" && !membership(actor).trainer && isVisible(actor)) : [];

/** Só o dono do treinador mexe nas pastas dele. */
const mayManage = (user, trainer) => !!trainer && (user.isGM || trainer.testUserPermission(user, "OWNER"));
const ownerOfBox = folder => game.actors.find(actor => actor.type === "character" && actor.folder?.id === folder?._source.folder);

/** Garante a pasta do treinador e as da equipe e da caixa. */
defineGMAction("ensureFolders", async ({ trainerId }, user) => {
  const trainer = game.actors.get(trainerId);
  if (!mayManage(user, trainer)) return false;
  if (!trainer.folder) {
    const home = await Folder.create({ name: trainer.name, type: "Actor" });
    await trainer.update({ folder: home.id });
  }
  for (const name of [PARTY_FOLDER, BOX_FOLDER]) {
    if (!subfolder(trainer, name)) await Folder.create({ name, type: "Actor", folder: trainer.folder.id });
  }
  return true;
});

defineGMAction("createBox", async ({ trainerId, name }, user) => {
  const trainer = game.actors.get(trainerId);
  if (!mayManage(user, trainer)) return null;
  const folder = await Folder.create({ name, type: "Actor", folder: trainer.folder.id, sort: Date.now() });
  return folder.id;
});

defineGMAction("editBox", async ({ folderId, name, color }, user) => {
  const folder = game.folders.get(folderId);
  if (!mayManage(user, ownerOfBox(folder))) return false;
  await folder.update({ ...(name ? { name } : {}), ...(color ? { color } : {}) });
  return true;
});

defineGMAction("deleteBox", async ({ folderId }, user) => {
  const folder = game.folders.get(folderId);
  if (!mayManage(user, ownerOfBox(folder)) || folder.contents.length) return false;
  await folder.delete();
  return true;
});

/** Prepara as pastas do treinador, pelo Mestre se for preciso. */
export async function ensureFolders(trainer) {
  if (trainer.folder && subfolder(trainer, PARTY_FOLDER) && subfolder(trainer, BOX_FOLDER)) return true;
  return askGM("ensureFolders", { trainerId: trainer.id });
}

/**
 * Põe um Pokémon na equipe ou numa caixa, na posição escolhida.
 * @param {Actor} pokemon
 * @param {object} place
 * @param {Actor} place.trainer
 * @param {"party"|"box"|"loose"} place.area
 * @param {string} [place.boxId]
 * @param {number} [place.slot]
 */
export async function placePokemon(pokemon, { trainer, area, boxId, slot }) {
  if (pokemon.type !== "pokemon") return;
  if (area === "party" && partyOf(trainer).filter(member => member !== pokemon).length >= PARTY_SIZE) {
    ui.notifications.warn("BPTU.Party.full", { localize: true });
    return;
  }
  if (!(await ensureFolders(trainer))) return;
  if (area === "loose") {
    await pokemon.update({ folder: trainer.folder.id, "flags.ptu.party": null });
    return;
  }
  const folder = area === "party" ? subfolder(trainer, PARTY_FOLDER) : game.folders.get(boxId) ?? subfolder(trainer, BOX_FOLDER);
  const siblings = area === "party" ? partyOf(trainer) : boxesOf(trainer).find(box => box.id === folder.id)?.members ?? [];
  const order = siblings.filter(member => member !== pokemon);
  order.splice(Math.clamp(slot ?? order.length, 0, order.length), 0, pokemon);
  const updates = order.map((member, index) => ({
    _id: member.id,
    [`flags.${MODULE_ID}.slot`]: index,
    ...(member === pokemon ? { folder: folder.id, "flags.ptu.party": { trainer: trainer.id, boxed: area === "box" } } : {})
  }));
  await Actor.updateDocuments(updates.filter(update => game.actors.get(update._id)?.isOwner));
}

/** Há lugar na equipe? */
export const hasPartyRoom = trainer => partyOf(trainer).length < PARTY_SIZE;
