import { STATS, STAT_ORDER, templatePath } from "../constants.mjs";
import { natureView } from "../view/actor.mjs";
import { speciesImage } from "../view/species.mjs";
import { countText } from "../view/text.mjs";
import { typeView } from "../view/types.mjs";
import { LevelPlan, MOVE_SLOTS } from "./plan.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

const STAT_ICONS = Object.fromEntries(STATS.map(({ key, icon }) => [key, icon]));

/** Subida de nível e evolução numa tela só, já preenchida. */
export class LevelWindow extends HandlebarsApplicationMixin(ApplicationV2) {
  /** @inheritDoc */
  static DEFAULT_OPTIONS = {
    classes: ["better-ptu", "bptu-level"],
    position: { width: 760, height: "auto" },
    window: { icon: "fa-solid fa-angles-up" },
    actions: {
      ability: LevelWindow.#onAbility,
      confirm: LevelWindow.#onConfirm,
      forget: LevelWindow.#onForget,
      learn: LevelWindow.#onLearn,
      point: LevelWindow.#onPoint,
      stage: LevelWindow.#onStage,
      suggest: LevelWindow.#onSuggest
    }
  };

  /** @override */
  static PARTS = { main: { template: templatePath("evolution/level"), scrollable: [".bptu-level__scroll"] } };

  #plan;
  #settle;

  /** Resolve com o plano confirmado, ou `null` se a janela for fechada. */
  outcome = new Promise(resolve => (this.#settle = resolve));

  constructor(plan, options) {
    super(options);
    this.#plan = plan;
  }

  /**
   * @param {Actor} actor
   * @param {number} newLevel
   */
  static async open(actor, newLevel) {
    const window = new LevelWindow(await LevelPlan.create(actor, newLevel), { id: `bptu-level-${actor.id}` });
    await window.render({ force: true });
    return window;
  }

  /** @override */
  get title() {
    const { actor, oldLevel, newLevel } = this.#plan;
    return newLevel > oldLevel ? game.i18n.format("BPTU.LevelUp.title", { name: actor.name, levels: `${oldLevel} → ${newLevel}` }) : game.i18n.format("BPTU.Evolution.title", { name: actor.name });
  }

  /** @inheritDoc */
  async _prepareContext(options) {
    const plan = this.#plan;
    const { actor } = plan;
    return Object.assign(await super._prepareContext(options), {
      name: actor.name,
      img: actor.img,
      stages: await this.#stageViews(),
      isEvolving: !!plan.stage,
      isOnlyEvolution: plan.newLevel === plan.oldLevel,
      evolution: plan.stage ? { name: plan.stage.species.name, img: await artOf(actor, plan.stage.species), types: plan.stage.species.system.types.map(typeView) } : null,
      stats: this.#statViews(),
      pointsLeft: plan.pointsLeft,
      pointsText: plan.pointsLeft > 0 ? countText("BPTU.Stat.left", plan.pointsLeft) : null,
      moves: { known: plan.known.map(move => moveRow(move, !plan.forgotten.has(move.id))), learnable: plan.learnable.map(move => moveRow(move, plan.learned.has(move.uuid))), count: plan.movesCount, max: MOVE_SLOTS, isFull: plan.movesCount >= MOVE_SLOTS },
      abilities: await this.#abilityViews()
    });
  }

  /** @inheritDoc */
  _onClose(options) {
    super._onClose(options);
    this.#settle(null);
  }

  async #stageViews() {
    const { actor, stages, stage } = this.#plan;
    if (!stages.length) return [];
    const views = await Promise.all(stages.map(async ({ slug, species }) => ({ slug, name: species.name, img: await artOf(actor, species), isPicked: stage?.slug === slug })));
    return [...views, { slug: "", name: game.i18n.format("BPTU.Evolution.stay", { name: actor.species.name }), img: actor.img, isPicked: !stage }];
  }

  #statViews() {
    const plan = this.#plan;
    const totals = plan.totals();
    const nature = natureView(plan.actor);
    const highest = Math.max(...Object.values(totals), 1);
    return STAT_ORDER.map(key => {
      const before = plan.actor.system.stats[key].total;
      return {
        key,
        icon: STAT_ICONS[key],
        label: game.i18n.localize(`BPTU.Stat.${key}`),
        nature: nature.up === key ? "up" : nature.down === key ? "down" : null,
        points: plan.points[key],
        before,
        total: totals[key],
        change: totals[key] - before,
        percent: Math.round((totals[key] / highest) * 100),
        canAdd: plan.pointsLeft > 0,
        canRemove: plan.points[key] > plan.floorOf(key)
      };
    });
  }

  /** Só aparecem os grupos em que há o que escolher ou o que mudou. */
  async #abilityViews() {
    const plan = this.#plan;
    const tiers = plan.abilities.filter(tier => tier.options.length > 1 && (tier.isNew || plan.stage));
    return Promise.all(tiers.map(async tier => ({
      id: tier.id,
      label: game.i18n.localize(`BPTU.AbilityTier.${tier.id}`),
      options: (await Promise.all(tier.options.map(async option => ({ slug: option.slug, item: await fromUuid(option.uuid ?? "") }))))
        .filter(option => option.item)
        .map(({ slug, item }) => ({ slug, name: item.name, tip: item.system.effect, isPicked: tier.chosen === slug, isTaken: plan.abilities.some(other => other !== tier && other.chosen === slug) }))
    })));
  }

  static #onAbility(_event, target) {
    this.#plan.chooseAbility(target.dataset.tier, target.dataset.slug);
    this.render();
  }

  static #onConfirm() {
    this.#settle(this.#plan);
    return this.close();
  }

  static #onForget(_event, target) {
    this.#plan.toggleKnown(target.dataset.id);
    this.render();
  }

  static #onLearn(_event, target) {
    this.#plan.toggleLearned(target.dataset.uuid);
    this.render();
  }

  static #onPoint(event, target) {
    this.#plan.addPoints(target.dataset.stat, Number(target.dataset.delta) * (event.shiftKey ? 5 : 1));
    this.render();
  }

  static async #onStage(_event, target) {
    await this.#plan.chooseStage(target.dataset.slug);
    this.render();
  }

  static #onSuggest() {
    this.#plan.suggestPoints();
    this.render();
  }
}

/** Desenho da nova forma, com o sexo e o shiny do Pokémon. */
async function artOf(actor, species) {
  const art = await game.ptu.species.generator.getImage(species, { gender: actor.system.gender, shiny: actor.system.shiny }).catch(() => null);
  return art ?? speciesImage(species);
}

function moveRow(move, isOn) {
  const { category, damageBase, type } = move.system;
  return { id: move.id, uuid: move.uuid, name: move.name, type: typeView(type), category: game.i18n.localize(`BPTU.Category.${category}`), db: Number(damageBase) || null, tip: move.system.effect, isOn };
}
