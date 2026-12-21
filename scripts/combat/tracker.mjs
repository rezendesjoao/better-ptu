import { renderPartial } from "../templates.mjs";
import { actorView, canSeeHealth } from "../view/actor.mjs";

/** O PTR ainda usa os nomes antigos destes textos, que o Foundry 14 não conhece mais. */
const CONTROL_LABELS = {
  toggleHidden: ["COMBATANT.Hide", "COMBATANT.Show"],
  toggleDefeated: ["COMBATANT.MarkDefeated", "COMBATANT.UnmarkDefeated"],
  pingCombatant: ["COMBATANT.Ping", "COMBATANT.Ping"],
  toggleActed: ["BPTU.Combat.markActed", "BPTU.Combat.unmarkActed"]
};

/** Completa o rastreador de combate do Foundry com a vida, os tipos e quem já agiu. */
export function registerCombatTracker() {
  Hooks.on("renderCombatTracker", (tracker, html) => decorate(tracker, html));
  Hooks.on("updateActor", foundry.utils.debounce(() => ui.combat.rendered && decorate(ui.combat, ui.combat.element), 50));
}

function decorate(tracker, html) {
  for (const row of html.querySelectorAll(".combatant[data-combatant-id]")) {
    const combatant = tracker.viewed?.combatants.get(row.dataset.combatantId);
    if (!combatant?.actor) continue;
    row.classList.add("bptu-scope", "bptu-combatant");
    row.classList.toggle("has-acted", combatant.hasActed);
    fixLabels(row);
    row.querySelector(".bptu-combatant__health")?.remove();
    row.querySelector(".token-name .name")?.after(renderPartial("combatant", combatantView(combatant)));
  }
}

function combatantView({ actor, token }) {
  const { health, types } = actorView(actor);
  return { health, types, showsHealth: canSeeHealth(actor, token), showsNumbers: actor.testUserPermission(game.user, "OBSERVER") };
}

function fixLabels(row) {
  for (const [action, [off, on]] of Object.entries(CONTROL_LABELS)) {
    const button = row.querySelector(`[data-action="${action}"]`);
    button?.setAttribute("aria-label", game.i18n.localize(button.classList.contains("active") ? on : off));
  }
}
