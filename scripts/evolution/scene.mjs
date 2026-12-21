import { MODULE_ID } from "../constants.mjs";
import { setting } from "../settings.mjs";

const SCENE_MS = 6200;
const CALM_MS = 3200;

/** Mostra a evolução na tela de todos que veem a mensagem, na mesma faixa do "jogo pausado". */
export function registerEvolutionScene() {
  Hooks.on("createChatMessage", message => {
    const evolution = message.getFlag(MODULE_ID, "evolution");
    if (evolution && message.visible && setting("fieldAnimations")) play(evolution);
  });
}

function play({ from, to }) {
  const isCalm = game.settings.get("core", "photosensitiveMode") || matchMedia("(prefers-reduced-motion: reduce)").matches;
  const scene = document.createElement("div");
  scene.className = `bptu-scope bptu-evolution ${isCalm ? "is-calm" : ""}`;
  scene.setAttribute("role", "status");
  const stage = document.createElement("div");
  stage.append(sprite(from, "from"), sprite(to, "to"));
  scene.append(stage, line("BPTU.Evolution.starting", { name: from.name }), line("BPTU.Evolution.done", { name: from.name, form: to.name }));
  scene.addEventListener("click", () => scene.remove());
  document.body.append(scene);
  setTimeout(() => scene.remove(), isCalm ? CALM_MS : SCENE_MS);
}

function sprite({ img }, role) {
  const image = document.createElement("img");
  Object.assign(image, { src: img, alt: "", className: `bptu-evolution__${role}` });
  return image;
}

function line(key, data) {
  const text = document.createElement("p");
  text.textContent = game.i18n.format(key, data);
  return text;
}
