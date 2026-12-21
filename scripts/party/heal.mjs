import { MODULE_ID, templatePath } from "../constants.mjs";
import { healthView } from "../view/actor.mjs";

/** O Centro Pokémon cura até três ferimentos por dia, pela regra do PTR. */
const INJURIES_PER_VISIT = 3;

/**
 * Cura como o Centro Pokémon: HP cheio, condições removidas, golpes recarregados e até três ferimentos.
 * @param {Actor[]} actors
 */
export async function healActors(actors) {
  const patients = actors.filter(actor => actor.isOwner && needsCare(actor));
  if (!patients.length) return void ui.notifications.info("BPTU.Heal.nothing", { localize: true });
  const report = [];
  for (const actor of patients) report.push(await healActor(actor));
  await ChatMessage.create({
    speaker: { alias: game.i18n.localize("BPTU.Heal.title") },
    content: await foundry.applications.handlebars.renderTemplate(templatePath("chat/heal"), { report }),
    flags: { [MODULE_ID]: { card: "heal" } }
  });
}

const spentItems = actor => actor.items.filter(item => Number(item.flags?.ptu?.used) > 0 || Number(item.flags?.ptu?.eot) > 0);
const storedConditions = actor => actor.items.filter(item => item.type === "condition");

function needsCare(actor) {
  const { value, max, injuries } = actor.system.health;
  return value < max || injuries > 0 || spentItems(actor).length > 0 || storedConditions(actor).length > 0;
}

async function healActor(actor) {
  const before = healthView(actor);
  const conditions = storedConditions(actor);
  if (conditions.length) await actor.deleteEmbeddedDocuments("Item", conditions.map(item => item.id));
  const spent = spentItems(actor);
  if (spent.length) await actor.updateEmbeddedDocuments("Item", spent.map(item => ({ _id: item.id, "flags.ptu.used": 0, "flags.ptu.eot": 0 })));
  await actor.update({ "system.health.injuries": Math.max(before.injuries - INJURIES_PER_VISIT, 0) });
  const { ap, pp } = actor.system;
  await actor.update({
    "system.health.value": actor.system.health.max,
    ...(ap ? { "system.ap.value": ap.max } : {}),
    ...(pp ? { "system.pp.value": pp.max } : {})
  });
  return { name: actor.name, img: actor.img, before, after: healthView(actor), injuries: actor.system.health.injuries };
}
