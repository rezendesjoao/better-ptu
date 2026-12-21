import { recall, tokenOnField } from "../party/field.mjs";

/** Quando o Mestre confirma uma captura, o PTR deixa o token no mapa; aqui ele volta para a Pokébola. */
export function registerAfterCapture() {
  Hooks.on("updateActor", (actor, changes, _options, userId) => {
    const wasCaptured = foundry.utils.hasProperty(changes, "system.pokeball") && "ownership" in changes;
    if (userId === game.user.id && wasCaptured && tokenOnField(actor)) recall(actor);
  });
}
