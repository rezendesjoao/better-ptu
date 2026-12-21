import { defineGMAction } from "../gm-actions.mjs";
import { hasPartyRoom, partyOf, placePokemon } from "../party/party.mjs";
import { setting } from "../settings.mjs";
import { speciesImage } from "../view/species.mjs";
import { typeView } from "../view/types.mjs";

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
const SEARCH_RESULTS = 12;

/** O jogador não pode criar atores; o Mestre cria, com o jogador de dono. Ele só ganha um, no nível que a mesa usa. */
defineGMAction("createPokemon", async ({ speciesUuid, level, trainerId, nickname }, user) => {
  const trainer = game.actors.get(trainerId);
  const species = await fromUuid(speciesUuid);
  if (!trainer || !species || !(user.isGM || trainer.testUserPermission(user, "OWNER"))) return null;
  if (!user.isGM && partyOf(trainer).length) return null;
  const startingLevel = user.isGM ? level : setting("starterLevel");
  const generator = new game.ptu.species.generator(species);
  await generator.prepare({ minLevel: startingLevel, maxLevel: startingLevel, shinyChance: 0, statRandomness: 10, preventEvolution: true, alphaChance: 0, generateHeldItem: false });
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
 * Dados do passo do inicial.
 * @param {{region: string, query: string, picked: string|null}} state
 */
export async function starterView({ region, query, picked }) {
  const species = await speciesIndex();
  const choices = region === ANY ? searchSpecies(species, query) : REGIONS[region].map(number => species.find(entry => entry.number === number)).filter(Boolean);
  return {
    regions: [...Object.keys(REGIONS), ANY].map(id => ({ id, label: game.i18n.localize(`BPTU.Region.${id}`), isCurrent: id === region })),
    isSearching: region === ANY,
    query,
    choices: await Promise.all(choices.map(async starter => ({ ...starter, img: await speciesImage(await fromUuid(starter.uuid)), types: starter.types.map(typeView), isPicked: starter.uuid === picked }))),
    picked: species.find(starter => starter.uuid === picked)?.name ?? null
  };
}
