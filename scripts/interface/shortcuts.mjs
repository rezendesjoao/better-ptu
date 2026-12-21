import { MODULE_ID } from "../constants.mjs";
import { sendOut } from "../party/field.mjs";
import { openPartyBox } from "../party/party-box.mjs";

/** Atalho de teclado, que precisa existir antes de o jogo carregar. */
export function registerKeybindings() {
  game.keybindings.register(MODULE_ID, "openPartyBox", {
    name: "BPTU.Party.open",
    editable: [{ key: "KeyP", modifiers: ["Shift"] }],
    onDown: () => {
      togglePartyBox();
      return true;
    }
  });
}

/** Entradas da Party Box na barra de ferramentas e no menu dos atores. */
export function registerShortcuts() {
  Hooks.on("getSceneControlButtons", ({ tokens }) => {
    if (tokens) tokens.tools.bptuPartyBox = { name: "bptuPartyBox", title: "BPTU.Party.openHint", icon: "fa-solid fa-computer-classic", button: true, order: Object.keys(tokens.tools).length, onChange: () => openPartyBox() };
  });
  Hooks.on("getActorContextOptions", (_directory, entries) => {
    const actorOf = element => game.actors.get(element.closest("[data-entry-id]")?.dataset.entryId);
    entries.unshift(
      { label: "BPTU.Party.open", icon: "fa-solid fa-computer-classic", visible: element => ["character", "pokemon"].includes(actorOf(element)?.type) && actorOf(element).isOwner, onClick: (_event, element) => openPartyBox(actorOf(element)) },
      { label: "BPTU.Party.sendOut", icon: "fa-solid fa-arrow-up-from-bracket", visible: element => actorOf(element)?.type === "pokemon" && actorOf(element).isOwner, onClick: (_event, element) => sendOut(actorOf(element)) }
    );
  });
}

function togglePartyBox() {
  const open = foundry.applications.instances.get("bptu-party-box");
  return open ? open.close() : openPartyBox();
}
