import { MODULE_ID } from "./constants.mjs";

const { BooleanField, NumberField } = foundry.data.fields;

const WORLD_SETTINGS = ["joinCombat", "consumeItems", "removeDuplicates", "guidedEvolution", "offerCreation"];
/** Números da mesa, com o que o livro do PTR sugere. */
const WORLD_NUMBERS = {
  startingMoney: { initial: 5000, min: 0 },
  starterLevel: { initial: 5, min: 1, max: 100 }
};
const CLIENT_SETTINGS = ["battlePanel", "chatCards", "windowTheme", "fieldAnimations", "guidedTrainerLevel", "translateTexts"];
/** Estas só valem depois de recarregar, porque ligam ganchos na abertura do jogo. */
const NEEDS_RELOAD = ["battlePanel", "chatCards", "windowTheme", "guidedEvolution", "translateTexts"];

/**
 * Lê uma configuração do módulo.
 * @param {string} key
 */
export const setting = key => game.settings.get(MODULE_ID, key);

/** Registra as configurações: as regras da mesa no mundo e a aparência em cada navegador. */
export function registerSettings() {
  for (const key of WORLD_SETTINGS) register(key, "world");
  for (const [key, options] of Object.entries(WORLD_NUMBERS)) register(key, "world", new NumberField({ required: true, nullable: false, integer: true, ...options }));
  for (const key of CLIENT_SETTINGS) register(key, "client");
  game.settings.register(MODULE_ID, "panelPosition", { scope: "client", config: false, type: Object, default: {} });
  game.settings.register(MODULE_ID, "panelState", { scope: "client", config: false, type: Object, default: { tab: "moves", minimized: false } });
}

function register(key, scope, type = new BooleanField({ initial: true })) {
  game.settings.register(MODULE_ID, key, {
    name: `BPTU.Setting.${key}.name`,
    hint: `BPTU.Setting.${key}.hint`,
    scope,
    config: true,
    type,
    requiresReload: NEEDS_RELOAD.includes(key)
  });
}
