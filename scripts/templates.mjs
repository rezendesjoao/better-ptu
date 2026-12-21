import { templatePath } from "./constants.mjs";

const PARTIALS = [
  "type", "gender", "health", "experience", "conditions", "usage", "costs", "tools", "move", "moves", "item", "section",
  "stats", "radar", "matchups", "skill", "effects", "modifiers", "boss", "command"
];
const CARDS = ["head", "duel", "remaining", "attack", "damage", "result", "usage", "throw", "capture", "check", "initiative", "reminder"];
const WIZARD = ["profile", "skills", "edges", "features", "stats", "starter", "shop", "review", "entry", "list", "owned"];
const RUNTIME_OPTIONS = { allowProtoMethodsByDefault: true, allowProtoPropertiesByDefault: true };

/** Registra os pedaços de template usados por várias telas e os cartões do chat. */
export function registerTemplates() {
  return foundry.applications.handlebars.loadTemplates({
    ...Object.fromEntries(PARTIALS.map(name => [`bptu.${name}`, templatePath(`partials/${name}`)])),
    ...Object.fromEntries(CARDS.map(name => [`bptu.card-${name}`, templatePath(`chat/${name}`)])),
    ...Object.fromEntries(WIZARD.map(name => [`bptu.wizard-${name}`, templatePath(`wizard/${name}`)])),
    "bptu.combatant": templatePath("combat/combatant")
  });
}

/**
 * Monta um pedaço de template na hora, para os ganchos do Foundry que não esperam.
 * @param {string} name
 * @param {object} data
 * @returns {HTMLElement}
 */
export function renderPartial(name, data) {
  const template = document.createElement("template");
  template.innerHTML = Handlebars.partials[`bptu.${name}`](data, RUNTIME_OPTIONS).trim();
  return template.content.firstElementChild;
}
