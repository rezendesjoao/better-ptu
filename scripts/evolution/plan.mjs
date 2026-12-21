import { STAT_ORDER } from "../constants.mjs";
import { importPTR } from "../ptr.mjs";
import { levelFromPredicate } from "../view/species.mjs";

/** Quantos golpes de nível um Pokémon guarda. */
export const MOVE_SLOTS = 6;

const STARTING_POINTS = 10;
/** Peso do jeito como o jogador já distribuiu; o resto segue os atributos base da espécie. */
const HABIT_WEIGHT = 0.7;
/** Em que nível cada grupo de habilidades abre. */
const TIERS = [
  { id: "basic", level: 1 },
  { id: "advanced", level: 20 },
  { id: "high", level: 40 }
];

let Predicate = null;

/** Prepara o leitor de condições do PTR, usado na hora de desenhar as fichas. */
export async function loadEvolutionRules() {
  ({ PTUPredicate: Predicate } = await importPTR("module/system/predication.js"));
}

/**
 * Formas para as quais um Pokémon pode evoluir num nível. A lista do PTR mistura ramos da mesma família,
 * então só vale o que pede mais nível que a forma atual.
 * @param {Actor} actor
 * @param {number} [level]
 */
export function evolutionStages(actor, level = actor.system.level.current) {
  const { species } = actor;
  const line = species?.system.evolutions ?? [];
  const position = line.findIndex(stage => stage.slug === species?.slug);
  if (!Predicate || position < 0) return [];
  const options = new Set([...actor.getRollOptions(["evolution"]).filter(option => !option.startsWith("self:level:")), `self:level:${level}`]);
  if (options.has("self:evolution-forbidden")) return [];
  const ownLevel = levelFromPredicate(line[position].predicate) ?? 0;
  return line
    .slice(position + 1)
    .map(({ uuid, slug, predicate }) => ({ uuid, slug, predicate: predicate ?? [], level: levelFromPredicate(predicate) }))
    .filter(stage => (stage.level ?? Infinity) > ownLevel && Predicate.test(stage.predicate, options));
}

const slugOf = item => item.slug ?? item.system.slug;
const sum = values => values.reduce((total, value) => total + value, 0);

/** Tudo o que muda quando um Pokémon sobe de nível ou evolui, já preenchido com uma sugestão. */
export class LevelPlan {
  /** Formas possíveis, com a espécie carregada. */
  stages = [];
  /** Forma escolhida, ou `null` para continuar na atual. */
  stage = null;
  /** Pontos de nível em cada atributo. */
  points = {};
  /** Golpes que o Pokémon já sabe e os que pode aprender agora. */
  known = [];
  learnable = [];
  forgotten = new Set();
  learned = new Set();
  /** Habilidades de cada grupo aberto. */
  abilities = [];

  constructor(actor, newLevel) {
    this.actor = actor;
    this.oldLevel = actor.system.level.current;
    this.newLevel = newLevel;
  }

  /**
   * @param {Actor} actor
   * @param {number} newLevel
   */
  static async create(actor, newLevel) {
    const plan = new LevelPlan(actor, newLevel);
    const stages = await Promise.all(evolutionStages(actor, newLevel).map(async stage => ({ ...stage, species: await fromUuid(stage.uuid) })));
    plan.stages = stages.filter(stage => stage.species);
    await plan.chooseStage(plan.#suggestedStage());
    return plan;
  }

  get species() {
    return this.stage?.species ?? this.actor.species;
  }

  get totalPoints() {
    return STARTING_POINTS + this.newLevel + (Number(this.actor.system.modifiers.statPoints?.total) || 0);
  }

  get pointsLeft() {
    return this.totalPoints - sum(Object.values(this.points));
  }

  get movesCount() {
    return this.known.length - this.forgotten.size + this.learned.size;
  }

  /** Quem evolui redistribui tudo; quem só sobe de nível não desfaz o que já tinha. */
  floorOf(stat) {
    return this.stage ? 0 : Number(this.actor.system.stats[stat].levelUp) || 0;
  }

  /** Troca a forma escolhida e refaz a sugestão para ela. */
  async chooseStage(slug) {
    this.stage = this.stages.find(stage => stage.slug === slug) ?? null;
    this.suggestPoints();
    await this.#prepareMoves();
    this.#prepareAbilities();
  }

  /** Mantém a proporção que o jogador vinha usando e completa com os pontos novos. */
  suggestPoints() {
    const current = Object.fromEntries(STAT_ORDER.map(stat => [stat, Number(this.actor.system.stats[stat].levelUp) || 0]));
    const base = Object.fromEntries(STAT_ORDER.map(stat => [stat, Number(this.species.system.stats[stat]) || 0]));
    const spent = sum(Object.values(current));
    const habit = spent ? HABIT_WEIGHT : 0;
    const share = stat => habit * (current[stat] / (spent || 1)) + (1 - habit) * (base[stat] / (sum(Object.values(base)) || 1));
    this.points = { ...current };
    for (let left = this.pointsLeft; left > 0; left--) {
      const behind = stat => share(stat) * this.totalPoints - this.points[stat];
      this.points[STAT_ORDER.reduce((best, stat) => (behind(stat) > behind(best) ? stat : best))]++;
    }
  }

  addPoints(stat, amount) {
    const change = amount > 0 ? Math.min(amount, Math.max(this.pointsLeft, 0)) : Math.max(amount, this.floorOf(stat) - this.points[stat]);
    this.points[stat] += change;
  }

  /** Atributos finais, pela mesma conta que o PTR faz na ficha. */
  totals() {
    const { stats, modifiers } = this.actor.system;
    const actorStats = Object.fromEntries(
      STAT_ORDER.map(stat => {
        const value = this.stage ? this.species.system.stats[stat] + (Number(modifiers.baseStats?.[stat]?.total) || 0) : stats[stat].value;
        return [stat, { ...stats[stat], value, levelUp: this.points[stat] }];
      })
    );
    const result = this.actor._calculateStatTotal({ level: this.newLevel, actorStats, levelUpPoints: this.totalPoints });
    return Object.fromEntries(STAT_ORDER.map(stat => [stat, result.stats[stat].total]));
  }

  toggleKnown(id) {
    if (!this.forgotten.delete(id)) this.forgotten.add(id);
    else if (this.movesCount > MOVE_SLOTS) this.forgotten.add(id);
  }

  toggleLearned(uuid) {
    if (this.learned.delete(uuid) || this.movesCount >= MOVE_SLOTS) return;
    this.learned.add(uuid);
  }

  chooseAbility(tierId, slug) {
    if (this.abilities.some(tier => tier.id !== tierId && tier.chosen === slug)) return;
    this.abilities.find(tier => tier.id === tierId).chosen = slug;
  }

  /** O resultado no formato que o PTR espera da janela de nível dele. */
  result() {
    const chosen = this.abilities.filter(tier => tier.chosen).map(tier => ({ ...tier.options.find(option => option.slug === tier.chosen), tier: tier.id }));
    const kept = new Set(chosen.map(ability => ability.slug));
    return {
      changed: { system: { stats: Object.fromEntries(STAT_ORDER.map(stat => [stat, { levelUp: this.points[stat] }])) } },
      moves: {
        add: this.learnable.filter(move => this.learned.has(move.uuid)).map(move => foundry.utils.mergeObject(move.toObject(), { flags: { ptu: { learnedFrom: "level" } } })),
        remove: this.known.filter(move => this.forgotten.has(move.id)).map(move => move.toObject())
      },
      abilities: {
        add: chosen.map(({ uuid, slug, tier }) => ({ uuid, slug, tier })),
        remove: this.abilities.filter(tier => tier.current && !kept.has(slugOf(tier.current))).map(tier => tier.current.toObject())
      },
      evolution: this.stage?.species ?? null
    };
  }

  /** A forma mais avançada, se houver uma só; com mais de uma, quem escolhe é o jogador. */
  #suggestedStage() {
    const highest = Math.max(...this.stages.map(stage => stage.level ?? 0));
    const last = this.stages.filter(stage => stage.level === highest);
    return last.length === 1 ? last[0].slug : null;
  }

  async #prepareMoves() {
    this.forgotten.clear();
    this.learned.clear();
    this.known = this.actor.itemTypes.move.filter(move => !move.isGranted);
    const knownSlugs = new Set(this.known.map(slugOf));
    const oldList = new Set(this.actor.species.system.moves.level.map(move => move.slug));
    const isNew = move => {
      const level = Number(move.level);
      if (this.stage && (move.level === "Evo" || (level <= this.newLevel && !oldList.has(move.slug)))) return true;
      return level > this.oldLevel && level <= this.newLevel;
    };
    const entries = new Map(this.species.system.moves.level.filter(move => isNew(move) && !knownSlugs.has(move.slug)).map(move => [move.slug, move]));
    this.learnable = (await Promise.all([...entries.values()].map(move => fromUuid(move.uuid)))).filter(Boolean);
    for (const move of [...this.learnable].reverse()) this.toggleLearned(move.uuid);
  }

  /** Ao evoluir, cada habilidade vira a que ocupa o mesmo lugar na lista da nova forma. */
  #prepareAbilities() {
    const owned = this.actor.itemTypes.ability;
    const oldLists = this.actor.species.system.abilities;
    const lists = this.species.system.abilities;
    const taken = new Set();
    this.abilities = [];
    for (const [index, { id, level }] of TIERS.entries()) {
      const current = owned.find(item => item.flags.ptu?.abilityChosen === id) ?? owned.find(item => !item.flags.ptu?.abilityChosen && !item.isGranted && oldLists[id]?.some(entry => entry.slug === slugOf(item)));
      const isUnlocked = level > this.oldLevel && level <= this.newLevel;
      if (!current && !isUnlocked && id !== "basic") continue;
      const reachable = TIERS.slice(0, index + 1).map(tier => tier.id).reverse();
      const options = reachable.flatMap(tier => lists[tier] ?? []).filter((entry, i, all) => entry.uuid && all.findIndex(other => other.slug === entry.slug) === i);
      const free = options.filter(option => !taken.has(option.slug));
      const chosen = (current && this.#sameAbility(slugOf(current), reachable, oldLists, lists, free)) ?? free[0]?.slug ?? null;
      if (chosen) taken.add(chosen);
      this.abilities.push({ id, current, options, chosen, isNew: !current });
    }
  }

  #sameAbility(slug, tiers, oldLists, lists, options) {
    if (!this.stage) {
      if (!options.some(option => option.slug === slug)) options.push({ slug });
      return slug;
    }
    for (const tier of tiers) {
      const place = (oldLists[tier] ?? []).findIndex(entry => entry.slug === slug);
      const match = place >= 0 ? lists[tier]?.[place] : null;
      if (match && options.some(option => option.slug === match.slug)) return match.slug;
    }
    return options.find(option => option.slug === slug)?.slug;
  }
}
