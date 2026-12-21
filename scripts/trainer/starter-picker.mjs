import { templatePath } from "../constants.mjs";
import { askGM, defineGMAction } from "../gm-actions.mjs";
import { placePokemon, hasPartyRoom } from "../party/party.mjs";
import { speciesImage } from "../view/species.mjs";
import { typeView } from "../view/types.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

const SPECIES_PACK = "ptu.species";
const SPECIES_FIELDS = ["system.number", "system.types", "system.evolutions", "system.slug", "system.form"];
/** Números da Pokédex dos iniciais de cada região. */
const REGIONS = {
  kanto: [1, 4, 7, 25, 133],
  johto: [152, 155, 158],
  hoenn: [252, 255, 258],
  sinnoh: [387, 390, 393],
  unova: [495, 498, 501],
  kalos: [650, 653, 656],
  alola: [722, 725, 728],
  galar: [810, 813, 816],
  paldea: [906, 909, 912]
};
/** Aba em que se procura qualquer Pokémon que ainda não evoluiu. */
const ANY = "any";
const SEARCH_RESULTS = 9;
const DEFAULT_LEVEL = 5;
const HIGHEST_LEVEL = 100;

/** O jogador não pode criar atores; o Mestre cria, com o jogador de dono. */
defineGMAction("createPokemon", async ({ speciesUuid, level, trainerId, nickname }, user) => {
  const trainer = game.actors.get(trainerId);
  const species = await fromUuid(speciesUuid);
  if (!trainer || !species || !(user.isGM || trainer.testUserPermission(user, "OWNER"))) return null;
  const generator = new game.ptu.species.generator(species);
  await generator.prepare({ minLevel: level, maxLevel: level, shinyChance: 0, statRandomness: 10, preventEvolution: true, alphaChance: 0, generateHeldItem: false });
  const { actor } = await generator.create({ folder: null });
  await actor.update({
    ...(nickname ? { name: nickname, "prototypeToken.name": nickname } : {}),
    ownership: trainer.ownership,
    "system.pokeball": "Basic Ball",
    "prototypeToken.disposition": trainer.prototypeToken.disposition
  });
  await actor.update({ "system.health.value": actor.system.health.max });
  await placePokemon(actor, { trainer, area: hasPartyRoom(trainer) ? "party" : "box" });
  return actor.id;
});

/** Escolha do Pokémon inicial, por região. */
export class StarterPicker extends HandlebarsApplicationMixin(ApplicationV2) {
  /** @inheritDoc */
  static DEFAULT_OPTIONS = {
    id: "bptu-starter-picker",
    classes: ["better-ptu", "bptu-starter"],
    position: { width: 760, height: "auto" },
    window: { title: "BPTU.Starter.title", icon: "fa-solid fa-star" },
    actions: { region: StarterPicker.#onRegion, pick: StarterPicker.#onPick, confirm: StarterPicker.#onConfirm }
  };

  /** @override */
  static PARTS = { main: { template: templatePath("trainer/starter") } };

  #trainer;
  #region = "kanto";
  #picked = null;
  #level = DEFAULT_LEVEL;
  #nickname = "";
  #query = "";

  constructor({ trainer, ...options }) {
    super(options);
    this.#trainer = trainer;
  }

  /** @inheritDoc */
  async _prepareContext(options) {
    const species = await speciesIndex();
    const choices = this.#region === ANY ? searchSpecies(species, this.#query) : REGIONS[this.#region].map(number => species.find(entry => entry.number === number)).filter(Boolean);
    return Object.assign(await super._prepareContext(options), {
      trainer: this.#trainer.name,
      regions: [...Object.keys(REGIONS), ANY].map(id => ({ id, label: game.i18n.localize(`BPTU.Region.${id}`), isCurrent: id === this.#region })),
      isSearching: this.#region === ANY,
      query: this.#query,
      choices: await Promise.all(choices.map(starter => this.#choiceView(starter))),
      picked: species.find(starter => starter.uuid === this.#picked)?.name ?? null,
      level: this.#level,
      nickname: this.#nickname
    });
  }

  /** @inheritDoc */
  async _onRender(context, options) {
    await super._onRender(context, options);
    this.element.querySelector("[name=level]").addEventListener("change", event => (this.#level = Math.clamp(Math.trunc(Number(event.target.value)) || DEFAULT_LEVEL, 1, HIGHEST_LEVEL)));
    this.element.querySelector("[name=nickname]").addEventListener("input", event => (this.#nickname = event.target.value));
    this.element.querySelector("[name=query]")?.addEventListener("input", foundry.utils.debounce(event => {
      this.#query = event.target.value;
      this.render();
    }, 250));
  }

  async #choiceView(starter) {
    return {
      ...starter,
      img: await speciesImage(await fromUuid(starter.uuid)),
      types: starter.types.map(typeView),
      primary: String(starter.types[0]).toLowerCase(),
      secondary: String(starter.types.at(-1)).toLowerCase(),
      isPicked: starter.uuid === this.#picked
    };
  }

  static #onRegion(_event, target) {
    this.#region = target.dataset.region;
    this.render();
  }

  static #onPick(_event, target) {
    this.#picked = target.dataset.uuid;
    this.render();
  }

  static async #onConfirm(_event, target) {
    if (!this.#picked) return;
    target.disabled = true;
    const id = await askGM("createPokemon", { speciesUuid: this.#picked, level: this.#level, trainerId: this.#trainer.id, nickname: this.#nickname.trim() });
    if (!id) return void (target.disabled = false);
    await this.close();
    game.actors.get(id)?.sheet.render(true);
  }
}

let speciesCache = null;

/** Todas as espécies, sem as formas regionais repetidas. */
async function speciesIndex() {
  if (speciesCache) return speciesCache;
  const index = await game.packs.get(SPECIES_PACK).getIndex({ fields: SPECIES_FIELDS });
  speciesCache = [...index]
    .filter(({ system }) => !system.form)
    .map(({ uuid, name, system }) => ({ uuid, name, types: system.types, number: Number(system.number), isFirstStage: (system.evolutions?.[0]?.slug ?? system.slug) === system.slug }))
    .sort((a, b) => a.number - b.number);
  return speciesCache;
}

function searchSpecies(species, query) {
  const text = query.trim().toLowerCase();
  return text ? species.filter(entry => entry.isFirstStage && entry.name.toLowerCase().includes(text)).slice(0, SEARCH_RESULTS) : [];
}

/**
 * Abre a escolha do inicial para um treinador.
 * @param {Actor} trainer
 */
export const openStarterPicker = trainer => new StarterPicker({ trainer }).render({ force: true });
