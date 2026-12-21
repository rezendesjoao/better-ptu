import { MODULE_ID } from "../constants.mjs";
import { askGM, defineGMAction } from "../gm-actions.mjs";
import { setting } from "../settings.mjs";
import { openLevels } from "./level-list.mjs";
import { isInCreation } from "./rules.mjs";
import { openWizard, TrainerWizard } from "./wizard.mjs";

const { DialogV2 } = foundry.applications.api;
const ARRIVAL_CHECK_MS = 50;
const ARRIVAL_ATTEMPTS = 60;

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

/** Liga os botões da aba de Atores. */
export function registerCreation() {
  CONFIG.PTU.ui.trainerLevelUp.sheetClass = TrainerWizard;
  Hooks.on("renderActorDirectory", (_app, element) => addDirectoryButtons(element));
}

/** Convida o jogador que ainda não tem ficha. */
export async function offerCreation() {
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

/** O Mestre cria treinadores e dá nível; o jogador cria a ficha dele ou continua a que deixou pela metade. */
function addDirectoryButtons(element) {
  element.querySelectorAll(".bptu-directory-button").forEach(button => button.remove());
  const owned = game.user.isGM ? [] : trainersOf(game.user);
  const unfinished = owned.find(isInCreation);
  const buttons = [];
  if (unfinished) buttons.push(directoryButton("fa-wand-magic-sparkles", "BPTU.Wizard.resume", () => openWizard(unfinished)));
  else if (!owned.length) buttons.push(directoryButton("fa-wand-magic-sparkles", "BPTU.Wizard.create", startCreation));
  if (game.user.isGM) buttons.push(directoryButton("fa-angles-up", "BPTU.Level.title", openLevels));
  element.querySelector(".directory-header")?.append(...buttons);
}

function directoryButton(icon, label, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "bptu-directory-button";
  button.innerHTML = `<i class="fa-solid ${icon}" inert></i> `;
  button.append(game.i18n.localize(label));
  button.addEventListener("click", () => onClick());
  return button;
}
