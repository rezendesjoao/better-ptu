import { MODULE_ID } from "../constants.mjs";
import { askGM, defineGMAction } from "../gm-actions.mjs";
import { setting } from "../settings.mjs";
import { isInCreation, pendingChoices } from "./rules.mjs";
import { openWizard, TrainerWizard } from "./wizard.mjs";

const { DialogV2 } = foundry.applications.api;
const ARRIVAL_CHECK_MS = 50;
const ARRIVAL_ATTEMPTS = 60;

/** Nível de cada treinador na última atualização, para saber quando ele sobe. */
const levels = new Map();

const trainersOf = user => game.actors.filter(actor => actor.type === "character" && actor.ownership[user.id] === CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER);

/** Jogadores não criam atores no Foundry; o Mestre cria a ficha, uma por jogador. */
defineGMAction("createTrainer", async (_data, user) => {
  const owned = trainersOf(user);
  if (!user.isGM && owned.length) return owned.find(isInCreation)?.id ?? null;
  const actor = await Actor.implementation.create({
    name: game.i18n.localize("BPTU.Wizard.newTrainer"),
    type: "character",
    ownership: user.isGM ? {} : { [user.id]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER },
    prototypeToken: { actorLink: true, disposition: CONST.TOKEN_DISPOSITIONS.FRIENDLY }
  });
  return actor.id;
});

/** Liga o botão da aba de Atores e a janela que abre ao subir de nível. */
export function registerCreation() {
  CONFIG.PTU.ui.trainerLevelUp.sheetClass = TrainerWizard;
  Hooks.on("renderActorDirectory", (_app, element) => addDirectoryButton(element));
  Hooks.on("updateActor", openAfterLevelUp);
}

/** Anota o nível de todos e convida o jogador que ainda não tem ficha. */
export async function offerCreation() {
  for (const actor of game.actors) if (actor.type === "character") levels.set(actor.id, actor.system.level.current);
  const { user } = game;
  const isWelcome = !user.isGM && setting("offerCreation") && !user.getFlag(MODULE_ID, "skipsOffer");
  if (!isWelcome || trainersOf(user).length || !game.users.activeGM) return;
  const isAccepted = await DialogV2.confirm({
    classes: ["better-ptu", "bptu-dialog"],
    window: { title: "BPTU.Wizard.offerTitle", icon: "fa-solid fa-wand-magic-sparkles" },
    content: `<p>${game.i18n.localize("BPTU.Wizard.offerText")}</p>`,
    yes: { label: "BPTU.Wizard.offerYes" },
    no: { label: "BPTU.Wizard.offerNo" }
  });
  if (isAccepted) await startCreation();
  else if (isAccepted === false) await user.setFlag(MODULE_ID, "skipsOffer", true);
}

/** Cria a ficha em branco e abre o assistente nela. */
export async function startCreation() {
  const id = await askGM("createTrainer", {});
  const actor = id ? await arrival(id) : null;
  if (!actor) return;
  if (!game.user.isGM && !game.user.character) await game.user.update({ character: id });
  // O Foundry abre a escolha de personagem para quem não tem um; ela não faz mais falta.
  if (!game.user.isGM) await game.user.sheet?.close();
  await openWizard(actor);
}

/** A resposta do Mestre pode chegar antes da ficha. */
async function arrival(id) {
  for (let attempt = 0; !game.actors.get(id) && attempt < ARRIVAL_ATTEMPTS; attempt++) await new Promise(resolve => setTimeout(resolve, ARRIVAL_CHECK_MS));
  return game.actors.get(id);
}

function addDirectoryButton(element) {
  const owned = game.user.isGM ? [] : trainersOf(game.user);
  const unfinished = owned.find(isInCreation);
  element.querySelector(".bptu-create-trainer")?.remove();
  if (owned.length && !unfinished) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "bptu-create-trainer";
  button.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles" inert></i> ';
  button.append(game.i18n.localize(unfinished ? "BPTU.Wizard.resume" : "BPTU.Wizard.create"));
  button.addEventListener("click", () => (unfinished ? openWizard(unfinished) : startCreation()));
  element.querySelector(".directory-header")?.append(button);
}

/** Abre para o jogador do treinador ou, sem ele na mesa, para quem deu o nível. */
function openAfterLevelUp(actor, _changes, _options, userId) {
  if (actor.type !== "character") return;
  const level = actor.system.level.current;
  const before = levels.get(actor.id) ?? level;
  levels.set(actor.id, level);
  if (level <= before || !setting("guidedTrainerLevel")) return;
  const player = game.users.find(user => user.active && !user.isGM && user.character === actor);
  if (game.user.id !== (player?.id ?? userId)) return;
  const { starter: _starter, ...choices } = pendingChoices(actor);
  if (Object.values(choices).some(count => count > 0)) openWizard(actor);
}
