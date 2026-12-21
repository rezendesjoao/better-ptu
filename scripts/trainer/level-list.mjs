import { templatePath } from "../constants.mjs";
import { countText } from "../view/text.mjs";
import { canGainLevel, canLoseLevel, changeLevel, choicesLeft, choosersOf } from "./levels.mjs";
import { loadTrainerRules } from "./rules.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

const ID = "bptu-trainer-levels";

/** O Mestre dá nível aos treinadores da mesa e vê quem ainda está escolhendo. */
class LevelList extends HandlebarsApplicationMixin(ApplicationV2) {
  /** @inheritDoc */
  static DEFAULT_OPTIONS = {
    id: ID,
    classes: ["better-ptu", "bptu-levels"],
    position: { width: 560, height: "auto" },
    window: { title: "BPTU.Level.title", icon: "fa-solid fa-angles-up" },
    actions: { change: LevelList.#onChange, giveAll: LevelList.#onGiveAll, openActor: LevelList.#onOpenActor }
  };

  /** @override */
  static PARTS = { main: { template: templatePath("wizard/levels"), scrollable: [".bptu-levels__list"] } };

  #refresh = () => this.render();

  /** Treinadores que têm um jogador como dono. */
  get #trainers() {
    return game.actors.filter(actor => actor.type === "character" && actor.hasPlayerOwner).sort((a, b) => a.name.localeCompare(b.name));
  }

  /** @inheritDoc */
  async _prepareContext(options) {
    return Object.assign(await super._prepareContext(options), { trainers: this.#trainers.map(trainerRow) });
  }

  /** @inheritDoc */
  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    Hooks.on("userConnected", this.#refresh);
  }

  /** @inheritDoc */
  async _onRender(context, options) {
    await super._onRender(context, options);
    for (const actor of this.#trainers) actor.apps[this.id] = this;
  }

  /** @inheritDoc */
  _onClose(options) {
    super._onClose(options);
    Hooks.off("userConnected", this.#refresh);
    for (const actor of game.actors) delete actor.apps[this.id];
  }

  static async #onChange(_event, target) {
    target.disabled = true;
    await changeLevel(game.actors.get(target.dataset.actorId), Number(target.dataset.delta));
  }

  static async #onGiveAll(_event, target) {
    target.disabled = true;
    for (const actor of this.#trainers) await changeLevel(actor, 1);
    this.render();
  }

  static #onOpenActor(_event, target) {
    return game.actors.get(target.dataset.actorId)?.sheet.render(true);
  }
}

function trainerRow(actor) {
  const players = choosersOf(actor);
  const left = choicesLeft(actor);
  return {
    id: actor.id,
    name: actor.name,
    img: actor.img,
    level: actor.system.level.current,
    players: players.map(user => user.name).join(", "),
    isOnline: players.some(user => user.active),
    canGain: canGainLevel(actor),
    canLose: canLoseLevel(actor),
    left,
    status: left ? countText("BPTU.Level.left", left) : game.i18n.localize("BPTU.Level.done")
  };
}

/** Abre a lista de níveis, ou traz para a frente a que já está aberta. */
export async function openLevels() {
  if (!game.user.isGM) return;
  await loadTrainerRules();
  const open = foundry.applications.instances.get(ID);
  return open ? open.bringToFront() : new LevelList().render({ force: true });
}
