import { MODULE_ID, templatePath } from "../constants.mjs";
import { importPTR } from "../ptr.mjs";
import { setting } from "../settings.mjs";
import { LevelWindow } from "./level-window.mjs";
import { evolutionStages, loadEvolutionRules } from "./plan.mjs";
import { registerEvolutionScene } from "./scene.mjs";

/** Tamanho do token de cada porte, como o PTR usa. */
const TOKEN_SIZES = { Tiny: 0.5, Small: 1, Medium: 1, Large: 2, Huge: 3, Gigantic: 4 };

/** Subidas de nível confirmadas aqui, à espera de o PTR gravar a ficha. */
const pending = new Map();

/** Liga a janela de nível e evolução no lugar da do PTR. */
export async function registerEvolution() {
  await loadEvolutionRules();
  registerEvolutionScene();
  Hooks.on("updateActor", (actor, _changes, _options, userId) => {
    const summary = pending.get(actor.id);
    if (userId !== game.user.id || !summary) return;
    pending.delete(actor.id);
    announce(actor, summary);
  });
  if (!setting("guidedEvolution")) return;
  const { LevelUpForm } = await importPTR("module/apps/level-up-form/sheet.js");
  LevelUpForm.prototype.render = function () {
    openLevelWindow(this.data.pokemon, this.data.newLevel, this.resolve);
    return this;
  };
}

/** O PTR segura a gravação até receber a resposta; fechar a janela sobe o nível sem escolher nada. */
async function openLevelWindow(actor, newLevel, resolve) {
  const window = await LevelWindow.open(actor, newLevel);
  const plan = await window.outcome;
  if (plan) pending.set(actor.id, summaryOf(plan));
  resolve(plan?.result());
}

/**
 * Evolui um Pokémon que já tem o nível, sem depender de ganhar experiência.
 * @param {Actor} actor
 */
export async function evolve(actor) {
  if (!actor.isOwner || !evolutionStages(actor).length) return;
  const window = await LevelWindow.open(actor, actor.system.level.current);
  const plan = await window.outcome;
  if (!plan?.stage) return;
  const summary = summaryOf(plan);
  await applyEvolution(actor, plan.result());
  await announce(actor, summary);
}

/** Mesmos passos que o PTR faz ao evoluir numa subida de nível. */
async function applyEvolution(actor, { changed, moves, abilities, evolution }) {
  const look = await newLook(actor, evolution);
  const oldMaxHp = actor.system.health.max;
  const removed = [...moves.remove, ...abilities.remove].map(item => item._id);
  const owned = new Map(actor.itemTypes.ability.map(item => [item.slug ?? item.system.slug, item]));
  const created = [evolution.toObject(), ...moves.add];
  for (const { uuid, slug, tier } of abilities.add) {
    if (owned.has(slug)) await owned.get(slug).update({ "flags.ptu.abilityChosen": tier });
    else created.push(foundry.utils.mergeObject((await fromUuid(uuid)).toObject(), { flags: { ptu: { abilityChosen: tier } } }));
  }
  if (removed.length) await actor.deleteEmbeddedDocuments("Item", removed);
  await actor.createEmbeddedDocuments("Item", created);
  await actor.update(foundry.utils.mergeObject(changed, look.actor), { ptu: { [actor.id]: { oldMaxHp } } });
  for (const token of actor.getActiveTokens(true, true)) await token.update(look.token);
}

/** Nome, imagem e tamanho da nova forma. O que o jogador personalizou fica como está. */
async function newLook(actor, evolution) {
  const { generator } = game.ptu.species;
  const traits = { gender: actor.system.gender, shiny: actor.system.shiny };
  const [oldArt, newArt] = await Promise.all([generator.getImage(actor.species, traits), generator.getImage(evolution, traits)]);
  const swap = path => (oldArt && newArt && withoutExtension(path) === withoutExtension(oldArt) ? `${newArt.replace(/\.\w+$/, "")}${path.match(/\.\w+$/)?.[0] ?? ""}` : path);
  const token = { "texture.src": swap(actor.prototypeToken.texture.src) };
  if (actor.name.slugify() === actor.species.slug) token.name = evolution.name;
  const { sizeClass } = evolution.system.size;
  if (sizeClass !== actor.species.system.size.sizeClass) token.width = token.height = TOKEN_SIZES[sizeClass] ?? 1;
  return {
    token,
    actor: foundry.utils.expandObject({ img: swap(actor.img), ...(token.name ? { name: token.name } : {}), prototypeToken: foundry.utils.expandObject(token) })
  };
}

const withoutExtension = path => String(path).replace(/^\//, "").replace(/\.\w+$/, "");

/** Guarda o que mostrar no chat antes de a ficha mudar. */
function summaryOf(plan) {
  const { actor } = plan;
  return {
    name: actor.name,
    img: actor.img,
    species: actor.species.name,
    evolution: plan.stage?.species.name ?? null,
    level: plan.newLevel > plan.oldLevel ? plan.newLevel : null,
    learned: plan.learnable.filter(move => plan.learned.has(move.uuid)).map(move => move.name),
    forgotten: plan.known.filter(move => plan.forgotten.has(move.id)).map(move => move.name)
  };
}

async function announce(actor, summary) {
  const evolution = summary.evolution ? { from: { name: summary.name, img: summary.img }, to: { name: summary.evolution, img: actor.img }, actor: actor.uuid } : null;
  const isPrivate = !actor.hasPlayerOwner;
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: await foundry.applications.handlebars.renderTemplate(templatePath("chat/evolution"), { ...summary, newImg: actor.img }),
    flags: { [MODULE_ID]: { card: "evolution", evolution } },
    ...(isPrivate ? { whisper: ChatMessage.getWhisperRecipients("GM") } : {})
  });
}
