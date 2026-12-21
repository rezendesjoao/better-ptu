import { MODULE_ID } from "./constants.mjs";

const QUERY = `${MODULE_ID}.gmAction`;
const TIMEOUT_MS = 15000;
const actions = new Map();

/** Registra o canal em que os jogadores pedem ao Mestre o que o Foundry não deixa eles fazerem. Quem pede vem do servidor, não do pedido. */
export function registerGMActions() {
  CONFIG.queries[QUERY] = ({ action, data }, { user }) => actions.get(action)?.(data, user) ?? null;
}

/**
 * Declara uma ação que só o Mestre executa.
 * @param {string} name
 * @param {function(object, User): Promise<*>} handler
 */
export const defineGMAction = (name, handler) => actions.set(name, handler);

/**
 * Executa a ação aqui, se este usuário é Mestre, ou pede ao Mestre conectado.
 * @param {string} action
 * @param {object} data Só valores que viram JSON
 */
export async function askGM(action, data) {
  if (game.user.isGM) return actions.get(action)(data, game.user);
  const gm = game.users.activeGM;
  if (!gm) return void ui.notifications.warn("BPTU.GM.missing", { localize: true });
  return gm.query(QUERY, { action, data }, { timeout: TIMEOUT_MS });
}
