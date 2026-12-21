import { MODULE_ID, templatePath } from "../constants.mjs";
import { askGM } from "../gm-actions.mjs";
import { partyOf } from "../party/party.mjs";
import { setting } from "../settings.mjs";
import { actorView, radarView, statViews } from "../view/actor.mjs";
import { skillViews } from "../view/skills.mjs";
import { countText, enrichEffect } from "../view/text.mjs";
import { BACKGROUNDS, BACKGROUND_SLOTS, backgroundOf, backgroundUpdate } from "./backgrounds.mjs";
import { Catalog } from "./catalog.mjs";
import { hasStartingLimits, isInCreation, loadTrainerRules, pendingChoices } from "./rules.mjs";
import { buyCart, givePokedex, shopView } from "./shop.mjs";
import { edgeThatRaised, isSkillEdge, skillBoard } from "./skill-board.mjs";
import { starterView } from "./starter.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

const STEPS = [
  { id: "profile", icon: "fa-id-badge", isCreationOnly: true },
  { id: "skills", icon: "fa-dice-d6" },
  { id: "edges", icon: "fa-bolt" },
  { id: "features", icon: "fa-crown" },
  { id: "stats", icon: "fa-chart-simple" },
  { id: "starter", icon: "fa-paw", isCreationOnly: true },
  { id: "shop", icon: "fa-bag-shopping", isCreationOnly: true },
  { id: "review", icon: "fa-flag-checkered", isCreationOnly: true }
];
/** No nível 1, nenhum atributo recebe mais que isto. */
const STARTING_STAT_LIMIT = 5;
const HIGHEST_LEVEL = 100;
const UNTRAINED_DICE = 2;
const FILTERS = ["classes", "mine", "general", "all"];
const SEARCH_DELAY = 250;
const LONGEST_NAME = 60;
const IMAGE_PATH = /\.(?:apng|avif|gif|jpe?g|png|svg|webp)(?:\?.*)?$/i;

const newCatalogState = () => ({ query: "", filter: null, showsLocked: false, open: null, effect: "" });
const ownedView = item => ({ id: item.id, uuid: item.uuid, name: item.name, img: item.img });
const bigStep = event => (event.shiftKey ? 5 : 1);

/** Assistente do treinador: monta a ficha do zero e, depois, guia cada subida de nível. */
export class TrainerWizard extends HandlebarsApplicationMixin(ApplicationV2) {
  /** @inheritDoc */
  static DEFAULT_OPTIONS = {
    classes: ["better-ptu", "bptu-wizard"],
    position: { width: 920, height: 740 },
    window: { icon: "fa-solid fa-wand-magic-sparkles", resizable: true },
    actions: {
      background: TrainerWizard.#onBackground,
      bonusOption: TrainerWizard.#onBonusOption,
      buy: TrainerWizard.#onBuy,
      cart: TrainerWizard.#onCart,
      claim: TrainerWizard.#onClaim,
      confirmStarter: TrainerWizard.#onConfirmStarter,
      drop: TrainerWizard.#onDrop,
      filter: TrainerWizard.#onFilter,
      finish: TrainerWizard.#onFinish,
      goStep: TrainerWizard.#onGoStep,
      lowerSkill: TrainerWizard.#onLowerSkill,
      pickSkill: TrainerWizard.#onPickSkill,
      pickSlot: TrainerWizard.#onPickSlot,
      pickStarter: TrainerWizard.#onPickStarter,
      point: TrainerWizard.#onPoint,
      portrait: TrainerWizard.#onPortrait,
      raiseSkill: TrainerWizard.#onRaiseSkill,
      region: TrainerWizard.#onRegion,
      showEntry: TrainerWizard.#onShowEntry,
      take: TrainerWizard.#onTake,
      toggleLocked: TrainerWizard.#onToggleLocked
    }
  };

  /** @override */
  static PARTS = { main: { template: templatePath("wizard/wizard"), scrollable: [".bptu-wizard__body"] } };

  #actor;
  #rules = null;
  #data = null;
  #steps;
  #step;
  #slot = null;
  #catalog = newCatalogState();
  #starter = { region: "kanto", query: "", picked: null, nickname: "", level: null };
  #cart = new Map();

  /**
   * @param {Actor} actor
   * @param {{step?: string}} [options]
   */
  constructor(actor, { step, ...options } = {}) {
    super({ id: `bptu-wizard-${actor.id}`, ...options });
    this.#actor = actor;
    const inCreation = isInCreation(actor);
    this.#steps = STEPS.filter(entry => inCreation || !entry.isCreationOnly || entry.id === step);
    this.#step = step ?? (inCreation ? "profile" : this.#firstPending());
  }

  /** @override */
  get title() {
    const { name, system } = this.#actor;
    return isInCreation(this.#actor) ? game.i18n.format("BPTU.Wizard.title", { name }) : game.i18n.format("BPTU.Wizard.levelTitle", { name, level: system.level.current });
  }

  /** Vai para um passo, com a janela já aberta. */
  goTo(step) {
    if (!this.#steps.some(entry => entry.id === step)) return;
    this.#step = step;
    this.#catalog = newCatalogState();
    const body = this.element?.querySelector(".bptu-wizard__body");
    if (body) body.scrollTop = 0;
    return this.render({ force: true });
  }

  /** @inheritDoc */
  _configureRenderOptions(options) {
    super._configureRenderOptions(options);
    // O título leva o nome, que muda no primeiro passo.
    options.window = { ...options.window, title: this.title };
  }

  /** @inheritDoc */
  async _prepareContext(options) {
    const pending = pendingChoices(this.#actor);
    const index = this.#steps.findIndex(step => step.id === this.#step);
    const left = pending[this.#step] ?? 0;
    return Object.assign(await super._prepareContext(options), {
      steps: this.#steps.map(({ id, icon }) => ({ id, icon, label: game.i18n.localize(`BPTU.Wizard.step.${id}`), isCurrent: id === this.#step, count: pending[id] ?? 0, isDone: pending[id] === 0 })),
      step: this.#step,
      isLoading: !this.#data,
      isFirst: index === 0,
      isLast: index === this.#steps.length - 1,
      intro: game.i18n.localize(`BPTU.Wizard.intro.${this.#step}`),
      left: left ? countText(`BPTU.Guide.${this.#step}.title`, left) : null,
      ...(this.#data ? await this.#stepContext() : {})
    });
  }

  /** @inheritDoc */
  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    this.#actor.apps[this.id] = this;
    this.#load();
  }

  /** @inheritDoc */
  async _onRender(context, options) {
    await super._onRender(context, options);
    for (const field of this.element.querySelectorAll("[data-field]")) field.addEventListener("change", () => this.#updateField(field));
    this.element.querySelector("[name=owner]")?.addEventListener("change", event => this.#changeOwner(event.target.value));
    this.element.querySelector("[name=nickname]")?.addEventListener("input", event => (this.#starter.nickname = event.target.value));
    this.element.querySelector("[name=level]")?.addEventListener("change", event => (this.#starter.level = Math.clamp(Math.trunc(Number(event.target.value)) || 1, 1, HIGHEST_LEVEL)));
    this.#watchSearch("query", text => (this.#catalog.query = text));
    this.#watchSearch("species", text => (this.#starter.query = text));
  }

  /** @inheritDoc */
  _onClose(options) {
    super._onClose(options);
    delete this.#actor.apps[this.id];
  }

  #watchSearch(name, store) {
    const search = foundry.utils.debounce(event => {
      store(event.target.value);
      this.render();
    }, SEARCH_DELAY);
    this.element.querySelector(`[name=${name}]`)?.addEventListener("input", search);
  }

  async #load() {
    this.#rules = await loadTrainerRules();
    const data = new this.#rules.TrainerLevelUpData(this.#actor);
    await data.load();
    data._compendiumFeatures = game.ptu.compendiumBrowser.packLoader.applyContentSetFilter(data._compendiumFeatures);
    this.#data = data;
    if (isInCreation(this.#actor)) await this.#giveStartingMoney();
    this.render();
  }

  async #giveStartingMoney() {
    if (this.#actor.system.money || this.#actor.getFlag(MODULE_ID, "gotMoney")) return;
    await this.#actor.update({ "system.money": setting("startingMoney"), [`flags.${MODULE_ID}.gotMoney`]: true });
  }

  #firstPending() {
    const pending = pendingChoices(this.#actor);
    return this.#steps.find(step => pending[step.id] > 0)?.id ?? this.#steps[0].id;
  }

  #stepContext() {
    switch (this.#step) {
      case "profile":
        return this.#profileContext();
      case "skills":
        return skillBoard(this.#actor, { rankUps: this.#data.getSkillRankUpData(), edgesLeft: this.#data.unspentEdgeSlots, chosenSlot: this.#slot });
      case "edges":
        return this.#edgesContext();
      case "features":
        return this.#featuresContext();
      case "stats":
        return this.#statsContext();
      case "starter":
        return this.#starterContext();
      case "shop":
        return shopView(this.#actor, this.#cart);
      default:
        return this.#reviewContext();
    }
  }

  #profileContext() {
    const { system, img, ownership } = this.#actor;
    const players = game.users.filter(user => !user.isGM);
    return {
      img,
      source: this.#actor._source,
      system,
      canBrowse: game.user.can("FILES_BROWSE"),
      owners: game.user.isGM ? players.map(user => ({ id: user.id, name: user.name, isOwner: ownership[user.id] === CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER })) : null
    };
  }

  #edgesContext() {
    const owned = this.#actor.itemTypes.edge.filter(item => !item.grantedBySameType);
    const skillEdges = owned.filter(isSkillEdge).length;
    return {
      catalog: this.#catalog,
      slots: this.#actor.system.edges,
      hasRoom: this.#data.unspentEdgeSlots > 0,
      owned: owned.filter(item => !isSkillEdge(item)).map(ownedView),
      skillEdges: skillEdges ? countText("BPTU.Wizard.skillEdges", skillEdges) : null,
      list: new Catalog(this.#actor, this.#rules).edges(this.#data._compendiumEdges, this.#catalog)
    };
  }

  #featuresContext() {
    const catalog = new Catalog(this.#actor, this.#rules);
    this.#catalog.filter ??= catalog.classes.length ? "mine" : "classes";
    return {
      catalog: this.#catalog,
      slots: this.#actor.system.feats,
      hasRoom: this.#data.unspentFeatureSlots > 0,
      owned: this.#actor.itemTypes.feat.filter(item => !item.grantedBySameType).map(ownedView),
      filters: FILTERS.map(id => ({ id, label: game.i18n.localize(`BPTU.Wizard.filter.${id}`), isCurrent: id === this.#catalog.filter })),
      bonuses: this.#data.pendingBonusItems.map(entry => this.#bonusView(entry, catalog)),
      list: catalog.features(this.#data._compendiumFeatures, this.#catalog)
    };
  }

  /** Um bônus de nível por escolher. Quem começou por uma das opções fica preso nela, como no PTR. */
  #bonusView({ index, level, options }, catalog) {
    const data = this.#data;
    const claimed = i => (options.length === 1 ? data._claimedCountSingleOption(index) : data._claimedCountForOption(index, i));
    const locked = options.length > 1 ? options.findIndex((_option, i) => claimed(i) > 0) : -1;
    const current = locked >= 0 ? locked : (data.bonusOptionSelections[index] ?? 0);
    const option = options[current];
    const kindText = (entry, count) => countText(`BPTU.Wizard.bonusKind.${entry.itemType}`, count, { group: entry.keywords?.length ? `[${entry.keywords.join(", ")}]` : "" });
    const entries = option.uuids?.length
      ? option.uuids.map(uuid => ({ uuid, name: data._resolvedUuids[uuid] ?? "", isMet: true, isOpen: this.#catalog.open === uuid }))
      : catalog.bonus(data.getBonusOptionItems(option), this.#catalog);
    return {
      title: game.i18n.format("BPTU.Wizard.bonus", { level }),
      text: kindText(option, (option.count ?? 1) - claimed(current)),
      options: options.length > 1 ? options.map((entry, i) => ({ id: i, bonus: index, label: kindText(entry, entry.count ?? 1), isCurrent: i === current, isDisabled: locked >= 0 && i !== locked })) : null,
      entries: entries.map(entry => ({ ...entry, bonus: index, option: current }))
    };
  }

  #statsContext() {
    const left = this.#data.unspentStatPoints;
    const limit = hasStartingLimits(this.#actor) ? STARTING_STAT_LIMIT : Infinity;
    return {
      radar: radarView(this.#actor),
      pointsLeft: left,
      limit: Number.isFinite(limit) ? limit : null,
      stats: statViews(this.#actor).map(stat => ({ ...stat, hint: game.i18n.localize(`BPTU.StatHint.${stat.key}`), canAdd: left > 0 && stat.levelUp < limit, canRemove: stat.levelUp > 0 }))
    };
  }

  async #starterContext() {
    const party = partyOf(this.#actor).map(actorView);
    if (party.length) return { party };
    const { nickname, level } = this.#starter;
    return { isGM: game.user.isGM, nickname, level: level ?? setting("starterLevel"), ...(await starterView(this.#starter)) };
  }

  #reviewContext() {
    const actor = this.#actor;
    const skills = skillViews(actor);
    return {
      img: actor.img,
      name: actor.name,
      stats: statViews(actor),
      best: skills.filter(skill => skill.dice > UNTRAINED_DICE).sort((a, b) => b.dice - a.dice),
      weak: skills.filter(skill => skill.dice < UNTRAINED_DICE),
      features: actor.itemTypes.feat.map(ownedView),
      edges: actor.itemTypes.edge.map(ownedView),
      party: partyOf(actor).map(actorView),
      money: actor.system.money,
      missing: Object.entries(pendingChoices(actor)).filter(([_id, count]) => count > 0).map(([id, count]) => ({ id, text: countText(`BPTU.Guide.${id}.title`, count) }))
    };
  }

  async #updateField(field) {
    const { field: path } = field.dataset;
    const text = path === "name" ? field.value.trim().slice(0, LONGEST_NAME) : field.value.trim();
    if ((path === "name" && !text) || (path === "img" && !IMAGE_PATH.test(text))) return this.render();
    const token = { name: { "prototypeToken.name": text }, img: { "prototypeToken.texture.src": text } }[path];
    await this.#actor.update({ [path]: text, ...token });
  }

  /** O Mestre escolhe de quem é a ficha; o jogador sem personagem passa a usar esta. */
  async #changeOwner(userId) {
    const { OWNER, NONE } = CONST.DOCUMENT_OWNERSHIP_LEVELS;
    const players = Object.fromEntries(game.users.filter(user => !user.isGM).map(user => [user.id, user.id === userId ? OWNER : NONE]));
    await this.#actor.update({ ownership: { ...this.#actor.ownership, ...players } });
    const user = game.users.get(userId);
    if (user && !user.character) await user.update({ character: this.#actor.id });
  }

  /** Itens com escolha própria abrem a pergunta do PTR, e desistir dela não é um erro. */
  async #add(target, action) {
    target.disabled = true;
    try {
      await action();
    } catch (error) {
      console.warn(`${MODULE_ID} |`, error);
    }
    this.render();
  }

  static async #onBackground(_event, target) {
    this.#slot = null;
    await this.#actor.update(backgroundUpdate(BACKGROUNDS.find(entry => entry.id === target.dataset.id)));
  }

  static #onBonusOption(_event, target) {
    this.#data.bonusOptionSelections[target.dataset.bonus] = Number(target.dataset.option);
    this.render();
  }

  static async #onBuy(_event, target) {
    target.disabled = true;
    await buyCart(this.#actor, this.#cart);
    this.#cart.clear();
    this.render();
  }

  static #onCart(event, target) {
    const { uuid, delta } = target.dataset;
    this.#cart.set(uuid, Math.max((this.#cart.get(uuid) ?? 0) + Number(delta) * bigStep(event), 0));
    this.render();
  }

  static #onClaim(_event, target) {
    const { uuid, bonus, option } = target.dataset;
    return this.#add(target, () => this.#data.claimBonusItem(uuid, Number(bonus), Number(option)));
  }

  static async #onConfirmStarter(_event, target) {
    const { picked, nickname, level } = this.#starter;
    if (!picked) return;
    target.disabled = true;
    const id = await askGM("createPokemon", { speciesUuid: picked, level: level ?? setting("starterLevel"), trainerId: this.#actor.id, nickname: nickname.trim() });
    if (id) this.#starter.picked = null;
    this.render();
  }

  static async #onDrop(_event, target) {
    await this.#actor.items.get(target.dataset.id)?.delete();
    this.render();
  }

  static #onFilter(_event, target) {
    Object.assign(this.#catalog, { filter: target.dataset.filter, open: null });
    this.render();
  }

  static async #onFinish(_event, target) {
    if (!isInCreation(this.#actor)) return this.close();
    target.disabled = true;
    await givePokedex(this.#actor);
    const { health, ap } = this.#actor.system;
    await this.#actor.update({ [`flags.${MODULE_ID}.isCreated`]: true, "system.health.value": health.max, "system.ap.value": ap.max });
    await this.close();
    ui.actors.render();
    this.#actor.sheet.render(true);
  }

  static #onGoStep(_event, target) {
    const { step, delta } = target.dataset;
    const index = this.#steps.findIndex(entry => entry.id === this.#step) + Number(delta ?? 0);
    return this.goTo(step ?? this.#steps[Math.clamp(index, 0, this.#steps.length - 1)].id);
  }

  static async #onLowerSkill(_event, target) {
    await edgeThatRaised(this.#actor, target.dataset.skill)?.delete();
    this.render();
  }

  /** Um clique põe a perícia no próximo lugar do antecedente; outro clique tira. */
  static async #onPickSkill(_event, target) {
    const { skill } = target.dataset;
    const background = backgroundOf(this.#actor);
    const current = background.find(slot => slot.skill === skill);
    const slot = current ?? background.find(entry => entry.id === this.#slot && !entry.skill) ?? background.find(entry => !entry.skill);
    if (!slot) return;
    this.#slot = current?.id ?? null;
    await this.#actor.update({ [`system.background.${slot.path}`]: current ? "" : skill });
  }

  /** Escolhe qual lugar do antecedente preencher, esvaziando o que estiver ocupado. */
  static async #onPickSlot(_event, target) {
    this.#slot = target.dataset.slot;
    const { path } = BACKGROUND_SLOTS.find(entry => entry.id === this.#slot);
    await this.#actor.update({ [`system.background.${path}`]: "" });
    this.render();
  }

  static #onPickStarter(_event, target) {
    this.#starter.picked = target.dataset.uuid;
    this.render();
  }

  static async #onPoint(event, target) {
    const { stat, delta } = target.dataset;
    const current = Number(this.#actor.system.stats[stat].levelUp) || 0;
    const limit = hasStartingLimits(this.#actor) ? Math.max(STARTING_STAT_LIMIT, current) : Infinity;
    const highest = Math.max(Math.min(current + this.#data.unspentStatPoints, limit), 0);
    await this.#actor.update({ [`system.stats.${stat}.levelUp`]: Math.clamp(current + Number(delta) * bigStep(event), 0, highest) });
  }

  static async #onPortrait() {
    const { FilePicker } = foundry.applications.apps;
    const callback = path => this.#actor.update({ img: path, "prototypeToken.texture.src": path });
    await new FilePicker.implementation({ current: this.#actor.img, type: "image", callback }).browse();
  }

  static #onRaiseSkill(_event, target) {
    const { skill } = target.dataset;
    const { edgeUuid } = this.#data.getSkillRankUpData().find(entry => entry.key === skill);
    return this.#add(target, () => this.#data.rankUpSkill(skill, edgeUuid));
  }

  static #onRegion(_event, target) {
    this.#starter.region = target.dataset.region;
    this.render();
  }

  static async #onShowEntry(_event, target) {
    const { uuid } = target.dataset;
    const item = this.#catalog.open === uuid ? null : await fromUuid(uuid);
    Object.assign(this.#catalog, { open: item ? uuid : null, effect: item ? await enrichEffect(item) : "" });
    this.render();
  }

  /** Depois de pegar uma classe, a lista passa para as Features dela. */
  static async #onTake(_event, target) {
    const isPickingClass = this.#step === "features" && this.#catalog.filter === "classes";
    const before = this.#actor.items.size;
    await this.#add(target, () => this.#data.addRegularItem(target.dataset.uuid));
    if (isPickingClass && this.#actor.items.size > before) TrainerWizard.#onFilter.call(this, null, { dataset: { filter: "mine" } });
  }

  static #onToggleLocked() {
    this.#catalog.showsLocked = !this.#catalog.showsLocked;
    this.render();
  }
}

/**
 * Abre o assistente de um treinador, ou traz para a frente o que já está aberto.
 * @param {Actor} actor
 * @param {{step?: string}} [options]
 */
export async function openWizard(actor, { step } = {}) {
  await loadTrainerRules();
  const open = foundry.applications.instances.get(`bptu-wizard-${actor.id}`);
  if (!open) return new TrainerWizard(actor, { step }).render({ force: true });
  if (step) await open.goTo(step);
  return open.bringToFront();
}
