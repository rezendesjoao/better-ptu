import { conditionChoices } from "../conditions.mjs";
import { CAPABILITY_ICONS, MODULE_ID, PARTY_SIZE, templatePath } from "../constants.mjs";
import { sendOut, tokenOnField } from "../party/field.mjs";
import { hasPartyRoom, partyOf, placePokemon } from "../party/party.mjs";
import { creationSteps } from "../trainer/guide.mjs";
import { canGainLevel, canLoseLevel, changeLevel, choicesLeft } from "../trainer/levels.mjs";
import { isInCreation } from "../trainer/rules.mjs";
import { actorView, effectViews, evasionViews, movementViews, radarView, statViews } from "../view/actor.mjs";
import { itemView } from "../view/items.mjs";
import { modifierGroups } from "../view/modifiers.mjs";
import { pocketViews } from "../view/pockets.mjs";
import { skillGroups, skillViews } from "../view/skills.mjs";
import { countText, plainText } from "../view/text.mjs";
import { ballThemes, themeOf } from "../view/themes.mjs";
import { matchupView } from "../view/types.mjs";
import { BetterActorSheet } from "./actor-sheet.mjs";
import { contestsContext, movesContext, pointsView } from "./pokemon-sheet.mjs";

const TABS = [
  { id: "profile", icon: "fa-solid fa-id-badge", label: "BPTU.Tab.profile" },
  { id: "bag", icon: "fa-solid fa-backpack", label: "BPTU.Tab.bag" },
  { id: "features", icon: "fa-solid fa-crown", label: "BPTU.Tab.features" },
  { id: "moves", icon: "fa-solid fa-hand-fist", label: "BPTU.Tab.combat" },
  { id: "effects", icon: "fa-solid fa-sparkles", label: "BPTU.Tab.effects" },
  { id: "contests", icon: "fa-solid fa-award", label: "BPTU.Tab.contests", setting: "variant.useContestRules" },
  { id: "details", icon: "fa-solid fa-sliders", label: "BPTU.Tab.details" }
];
const BIOGRAPHY = ["physicalDescription", "background", "personality", "goals", "dreams", "obsessions"];
const DEX_SHEET_PATH = "systems/ptu/src/module/apps/dex/sheet.js";

const isTabEnabled = tab => !tab.setting || game.settings.get("ptu", tab.setting);
const withPreview = view => ({ ...view, preview: plainText(view.effect), children: view.children.map(withPreview) });

/** Ficha do treinador, com a equipe sempre à vista. */
export class BetterTrainerSheet extends BetterActorSheet {
  /** @inheritDoc */
  static DEFAULT_OPTIONS = {
    classes: ["bptu-sheet--trainer"],
    actions: {
      openWizard: BetterTrainerSheet.#onOpenWizard,
      changeLevel: BetterTrainerSheet.#onChangeLevel,
      openDex: BetterTrainerSheet.#onOpenDex,
      openExperiencePool: BetterTrainerSheet.#onOpenExperiencePool,
      pickBall: BetterTrainerSheet.#onPickBall,
      sendOut: BetterTrainerSheet.#onSendOut
    }
  };

  /** @override */
  static TABS = { primary: { initial: "profile", tabs: TABS } };

  /** @override */
  static PARTS = {
    side: { template: templatePath("sheet/trainer-side") },
    tabs: { template: templatePath("sheet/tabs") },
    profile: { template: templatePath("sheet/trainer-profile"), scrollable: [""] },
    bag: { template: templatePath("sheet/trainer-bag"), scrollable: [""] },
    features: { template: templatePath("sheet/trainer-features"), scrollable: [""] },
    moves: { template: templatePath("sheet/pokemon-moves"), scrollable: [""] },
    effects: { template: templatePath("sheet/pokemon-effects"), scrollable: [""] },
    contests: { template: templatePath("sheet/pokemon-contests"), scrollable: [""] },
    details: { template: templatePath("sheet/trainer-details"), scrollable: [""] }
  };

  /** @override */
  _getTabsConfig(group) {
    const config = super._getTabsConfig(group);
    return { ...config, tabs: config.tabs.filter(isTabEnabled) };
  }

  /** @override */
  _configureRenderParts(options) {
    const parts = super._configureRenderParts(options);
    for (const tab of TABS) if (!isTabEnabled(tab)) delete parts[tab.id];
    return parts;
  }

  /** @inheritDoc */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const { actor } = this;
    return Object.assign(context, {
      view: actorView(actor),
      theme: themeOf(actor),
      stats: statViews(actor),
      radar: radarView(actor),
      ap: actionPointsView(actor),
      level: levelView(actor),
      party: partySlots(actor),
      conditions: conditionChoices(actor),
      effects: effectViews(actor),
      matchups: matchupView(actor)
    });
  }

  /** @inheritDoc */
  async _preparePartContext(partId, context, options) {
    const partContext = { ...(await super._preparePartContext(partId, context, options)), tab: context.tabs[partId] };
    const prepare = {
      profile: profileContext,
      bag: bagContext,
      features: featuresContext,
      moves: movesContext,
      contests: contestsContext,
      details: detailsContext
    }[partId];
    return Object.assign(partContext, await prepare?.(this.actor));
  }

  /** @inheritDoc */
  async _onRender(context, options) {
    await super._onRender(context, options);
    for (const search of this.element.querySelectorAll("[data-filter]")) search.addEventListener("input", () => filterItems(search));
  }

  /** @override */
  async _onDragStart(event) {
    const { actorId } = event.currentTarget.dataset;
    if (!actorId) return super._onDragStart(event);
    event.dataTransfer.setData("text/plain", JSON.stringify(game.actors.get(actorId).toDragData()));
  }

  /** @override */
  async _onDropActor(_event, pokemon) {
    if (pokemon.type !== "pokemon") return null;
    await placePokemon(pokemon, { trainer: this.actor, area: hasPartyRoom(this.actor) ? "party" : "box" });
    this.render();
    return pokemon;
  }

  static #onChangeLevel(_event, target) {
    return changeLevel(this.actor, Number(target.dataset.delta));
  }

  static #onOpenWizard(_event, target) {
    return game.modules.get(MODULE_ID).api.openWizard(this.actor, { step: target.dataset.step });
  }

  static async #onOpenDex() {
    const { PTUDexSheet } = await import(foundry.utils.getRoute(DEX_SHEET_PATH));
    return new PTUDexSheet(this.actor, this.ballStyle).render(true);
  }

  static #onOpenExperiencePool() {
    return new game.ptu.xpPoolSheet({ actor: this.actor }).render(true);
  }

  static #onPickBall(_event, target) {
    return this.actor.update({ "flags.ptu.theme": target.dataset.ball });
  }

  static async #onSendOut(_event, target) {
    await sendOut(game.actors.get(target.dataset.actorId));
    this.render();
  }
}

/** Esconde os itens que não batem com o texto digitado. */
function filterItems(search) {
  const query = search.value.trim().toLowerCase();
  for (const row of search.closest(".bptu-page").querySelectorAll(".bptu-item")) {
    row.classList.toggle("is-filtered", !!query && !row.textContent.toLowerCase().includes(query));
  }
}

/** O Mestre dá o nível; o que ele trouxe fica para o dono da ficha escolher. */
function levelView(actor) {
  const left = actor.isOwner && !isInCreation(actor) ? choicesLeft(actor) : 0;
  return { canGain: canGainLevel(actor), canLose: canLoseLevel(actor), choices: left ? countText("BPTU.Level.left", left) : null };
}

function actionPointsView(actor) {
  const { ap } = actor.system;
  const max = Math.max(Number(ap.max) || 0, 0);
  return {
    value: Number(ap.value) || 0,
    max,
    pips: Array.from({ length: max }, (_empty, i) => ({ value: i + 1, on: i < ap.value }))
  };
}

/** Os seis lugares da equipe, com os vazios no fim. */
function partySlots(actor) {
  const members = partyOf(actor).map(pokemon => ({ ...actorView(pokemon), isOnField: !!tokenOnField(pokemon) }));
  return Array.from({ length: Math.max(PARTY_SIZE, members.length) }, (_empty, i) => members[i] ?? null);
}

function profileContext(actor) {
  const { capabilities, initiative } = actor.system;
  return {
    steps: creationSteps(actor),
    points: pointsView(actor),
    skillGroups: skillGroups(actor),
    evasions: evasionViews(actor),
    initiative: initiative?.value ?? 0,
    movement: movementViews(capabilities)
  };
}

function bagContext(actor) {
  const items = [...actor.itemTypes.item, ...(actor.itemTypes.pokeball ?? [])].sort((a, b) => a.sort - b.sort);
  const visible = items.filter(item => item.type !== "item" || !item.grantedBySameType);
  return {
    pockets: pocketViews(visible, item => withPreview(itemView(item))),
    wealth: items.reduce((sum, item) => sum + (Number(item.system.cost) || 0) * (Number(item.system.quantity) || 0), Number(actor.system.money) || 0),
    recipes: actor.itemTypes.recipe.map(itemView).map(withPreview)
  };
}

function featuresContext(actor) {
  const bySort = (a, b) => a.sort - b.sort;
  const features = actor.itemTypes.feat.filter(item => !item.grantedBySameType).sort(bySort);
  const classes = features
    .filter(item => item.isClass)
    .map(item => [item, ...features.filter(other => other.system.class === item.name && other !== item)]);
  const placed = new Set(classes.flat());
  return {
    classes: classes.map(items => ({ name: items[0].name, items: items.map(itemView).map(withPreview) })),
    features: features.filter(item => !placed.has(item)).map(itemView).map(withPreview),
    featureSlots: slotsView(actor.system.feats),
    edges: actor.itemTypes.edge.filter(item => !item.grantedBySameType).sort(bySort).map(itemView).map(withPreview),
    edgeSlots: slotsView(actor.system.edges),
    abilities: actor.itemTypes.ability.map(itemView).map(withPreview)
  };
}

const slotsView = ({ total, max }) => ({ total, max, state: total > max ? "over" : total < max ? "free" : "full" });

function detailsContext(actor) {
  const { capabilities, background } = actor.system;
  const skills = skillViews(actor);
  const slot = (path, label) => ({
    path: `system.background.${path}`,
    label: game.i18n.localize(label),
    value: foundry.utils.getProperty(background, path) ?? ""
  });
  return {
    skillChoices: skills.map(({ key, label }) => ({ value: key, label })),
    skillRanks: skills,
    background: [
      slot("adept", "PTU.SkillAdept"),
      slot("novice", "PTU.SkillNovice"),
      ...["one", "two", "three"].map(key => slot(`pathetic.${key}`, "PTU.SkillPathetic"))
    ],
    balls: ballThemes(actor),
    biography: BIOGRAPHY.map(key => ({ key, label: game.i18n.localize(`PTU.${key.capitalize()}`), value: actor._source.system.biography?.[key] ?? "" })),
    capabilities: Object.entries(CAPABILITY_ICONS)
      .map(([key, icon]) => ({ key, icon, value: capabilities?.[key], label: game.i18n.localize(`BPTU.Capability.${key}`) }))
      .filter(entry => Number(entry.value) > 0),
    capabilityItems: actor.itemTypes.capability.map(itemView).map(withPreview),
    modifiers: modifierGroups(actor)
  };
}
