import { conditionChoices } from "../conditions.mjs";
import { CAPABILITY_ICONS, MODULE_ID, templatePath } from "../constants.mjs";
import { evolutionStages } from "../evolution/plan.mjs";
import { actorView, effectViews, evasionViews, movementViews, natureView, radarView, statViews } from "../view/actor.mjs";
import { itemView, moveView } from "../view/items.mjs";
import { skillViews } from "../view/skills.mjs";
import { evolutionLine } from "../view/species.mjs";
import { modifierGroups } from "../view/modifiers.mjs";
import { countText, plainText } from "../view/text.mjs";
import { matchupView } from "../view/types.mjs";
import { BetterActorSheet } from "./actor-sheet.mjs";

const TABS = [
  { id: "summary", icon: "fa-solid fa-id-card", label: "BPTU.Tab.summary" },
  { id: "moves", icon: "fa-solid fa-burst", label: "BPTU.Tab.moves" },
  { id: "skills", icon: "fa-solid fa-dice-d6", label: "BPTU.Tab.skills" },
  { id: "spirit", icon: "fa-solid fa-hand-holding-heart", label: "BPTU.Tab.spirit", setting: "variant.spiritPlaytest" },
  { id: "contests", icon: "fa-solid fa-award", label: "BPTU.Tab.contests", setting: "variant.useContestRules" },
  { id: "effects", icon: "fa-solid fa-sparkles", label: "BPTU.Tab.effects" },
  { id: "details", icon: "fa-solid fa-sliders", label: "BPTU.Tab.details" }
];

/** Ficha do Pokémon no formato da tela de resumo dos jogos. */
export class BetterPokemonSheet extends BetterActorSheet {
  /** @inheritDoc */
  static DEFAULT_OPTIONS = {
    classes: ["bptu-sheet--pokemon"],
    actions: { levelUp: BetterPokemonSheet.#onLevelUp, applyExperience: BetterPokemonSheet.#onApplyExperience, evolve: BetterPokemonSheet.#onEvolve }
  };

  /** @override */
  static TABS = { primary: { initial: "summary", tabs: TABS } };

  /** @override */
  static PARTS = {
    side: { template: templatePath("sheet/pokemon-side") },
    tabs: { template: templatePath("sheet/tabs") },
    ...Object.fromEntries(TABS.map(({ id }) => [id, { template: templatePath(`sheet/pokemon-${id}`), scrollable: [""] }]))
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
    const { trainer } = actor;
    return Object.assign(context, {
      view: actorView(actor),
      canEvolve: actor.isOwner && evolutionStages(actor).length > 0,
      stats: statViews(actor),
      radar: radarView(actor),
      nature: natureView(actor),
      natures: natureChoices(),
      trainer: trainer ? { id: trainer.id, name: trainer.name, img: trainer.img } : null,
      heldItems: actor.itemTypes.item.map(itemView),
      conditions: conditionChoices(actor),
      effects: effectViews(actor),
      matchups: matchupView(actor)
    });
  }

  /** @inheritDoc */
  async _preparePartContext(partId, context, options) {
    const partContext = { ...(await super._preparePartContext(partId, context, options)), tab: context.tabs[partId] };
    const prepare = { summary: summaryContext, moves: movesContext, skills: skillsContext, spirit: spiritContext, contests: contestsContext, details: detailsContext }[partId];
    return Object.assign(partContext, await prepare?.(this.actor));
  }

  /** Sobe o Pokémon até o teto do treinador, na regra de nível atrelado. */
  static #onLevelUp() {
    const { softCap, current, exp } = this.actor.system.level;
    const target = CONFIG.PTU.data.levelProgression[softCap] ?? exp;
    if (current >= softCap || target <= exp) return;
    return this.actor.update({ "system.level.exp": target, "system.level.pendingExp": 0 });
  }

  static #onEvolve() {
    return game.modules.get(MODULE_ID).api.evolve(this.actor);
  }

  /** Aplica a experiência guardada, sem passar do nível que o treinador controla. */
  static async #onApplyExperience() {
    const { exp, pendingExp } = this.actor.system.level;
    if (!pendingExp) return;
    const cap = this.actor.attributes.level.cap.current;
    const room = Math.max((CONFIG.PTU.data.levelProgression[cap] ?? Infinity) - exp, 0);
    let applied = Math.min(pendingExp, room);
    if (!applied) {
      const goesOver = await foundry.applications.api.DialogV2.confirm({
        classes: ["better-ptu", "bptu-dialog"],
        window: { title: "PTU.LevelCapReached.Title" },
        content: `<p>${game.i18n.format("PTU.LevelCapReached.Content", { name: this.actor.name, levelCap: cap })}</p>`
      });
      if (!goesOver) return;
      applied = pendingExp;
    }
    await this.actor.update({ "system.level.exp": exp + applied, "system.level.pendingExp": pendingExp - applied });
  }
}

const isTabEnabled = tab => !tab.setting || game.settings.get("ptu", tab.setting);

function natureChoices() {
  const short = name => game.i18n.localize(`BPTU.StatShort.${{ HP: "hp", Attack: "atk", Defense: "def", "Special Attack": "spatk", "Special Defense": "spdef", Speed: "spd" }[name]}`);
  return Object.entries(CONFIG.PTU.data.natureData).map(([name, [up, down]]) => ({
    value: name,
    label: up === down ? name : `${name} (+${short(up)} −${short(down)})`
  }));
}

const withPreview = view => ({ ...view, preview: plainText(view.effect) });

function summaryContext(actor) {
  const { capabilities, initiative } = actor.system;
  return {
    points: pointsView(actor),
    abilities: actor.itemTypes.ability.map(itemView).map(withPreview),
    evasions: evasionViews(actor),
    initiative: initiative?.value ?? 0,
    movement: movementViews(capabilities)
  };
}

/** Pontos de atributo que sobram ou passaram do limite. */
export function pointsView(actor) {
  const left = Number(actor.system.levelUpPoints) || 0;
  if (!left) return null;
  return left > 0 ? { state: "free", text: countText("BPTU.Stat.left", left) } : { state: "over", text: countText("BPTU.Stat.over", -left) };
}

/** Golpes, Struggles e manobras de um ator, já separados. */
export function movesContext(actor) {
  const groups = { moves: [], struggles: [], maneuvers: [] };
  const targets = [...game.user.targets].map(token => token.actor).filter(Boolean);
  for (const move of [...actor.attacks.values()].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))) {
    const group = move.system.isStruggle ? "struggles" : move.system.keywords?.includes("Maneuver") ? "maneuvers" : "moves";
    groups[group].push(withPreview(moveView(move, { targets })));
  }
  return { ...groups, usesPP: game.settings.get("ptu", "variant.usePP"), pp: actor.system.pp };
}

function skillsContext(actor) {
  const { capabilities } = actor.system;
  const numbers = Object.entries(CAPABILITY_ICONS)
    .map(([key, icon]) => ({ key, icon, value: key === "weightClass" ? actor.species?.system.size?.weightClass : capabilities?.[key], label: game.i18n.localize(`BPTU.Capability.${key}`) }))
    .filter(entry => Number(entry.value) > 0);
  return {
    skills: skillViews(actor),
    capabilities: numbers,
    naturewalk: [capabilities?.naturewalk ?? []].flat().filter(Boolean),
    capabilityItems: actor.itemTypes.capability.map(itemView).map(withPreview),
    edges: actor.itemTypes.pokeedge.map(itemView).map(withPreview),
    tutor: actor.system.tp
  };
}

function spiritContext(actor) {
  const { spirit, friendship } = actor.system;
  const actions = spiritActions(actor);
  const levels = [3, 2, 1, 0, -1, -2, -3].map(value => ({
    value,
    text: game.i18n.localize(`BPTU.Spirit.level${value < 0 ? "Minus" : ""}${Math.abs(value)}`),
    isCurrent: value === Math.clamp(spirit.value ?? 0, -3, 3)
  }));
  return { levels, actions, hearts: Array.from({ length: 6 }, (_empty, i) => i + 1).map(value => ({ value, isOn: value <= friendship })), caps: actor.attributes.level.cap };
}

/** Ações de espírito, das que o Pokémon já tem às que ele pode usar, separadas pelo momento de uso. */
function spiritActions(actor) {
  const owned = actor.itemTypes.spiritaction ?? [];
  const slugs = new Set(owned.map(item => item.system.slug));
  const shared = [...(actor.phantomItems?.values() ?? [])].filter(item => item.type === "spiritaction" && !slugs.has(item.system.slug));
  const groups = { onTurn: [], reaction: [], extended: [] };
  const byCost = (a, b) => (Number(a.system.cost) || 0) - (Number(b.system.cost) || 0) || a.name.localeCompare(b.name);
  for (const item of [...owned, ...shared].sort(byCost)) {
    const group = item.system.actionCost?.extended ? "extended" : item.system.frequency?.modifiers?.reaction ? "reaction" : "onTurn";
    groups[group].push(withPreview(itemView(item)));
  }
  return Object.entries(groups).map(([key, items]) => ({ key, items, label: game.i18n.localize(`BPTU.Spirit.${key}`) }));
}

/** Atributos e golpes de Concurso. */
export function contestsContext(actor) {
  const contests = actor.contests ?? actor.system.contests;
  return {
    contest: contests,
    contestStats: Object.entries(contests.stats).map(([key, stat]) => ({ key, ...stat, label: game.i18n.localize(`BPTU.Contest.${key}`) })),
    contestTypes: Object.keys(CONFIG.PTU.data.contestTypes).map(value => ({ value, label: game.i18n.localize(`BPTU.Contest.${value}`) })),
    contestMoves: actor.itemTypes.contestmove.map(itemView).map(withPreview)
  };
}

async function detailsContext(actor) {
  return {
    species: actor.species ? { name: actor.species.name, uuid: actor.species.uuid, number: actor.species.system.number, entry: plainText(actor.species.system.dexentry) } : null,
    evolutions: await evolutionLine(actor),
    background: ["increased", "decreased"].map(group => ({
      group,
      label: game.i18n.localize(`BPTU.Background.${group}`),
      slots: ["one", "two", "three"].map(slot => ({ path: `system.background.${group}.${slot}`, value: actor._source.system.background?.[group]?.[slot] ?? "" }))
    })),
    skillChoices: skillViews(actor).map(({ key, label }) => ({ value: key, label })),
    modifiers: modifierGroups(actor)
  };
}
