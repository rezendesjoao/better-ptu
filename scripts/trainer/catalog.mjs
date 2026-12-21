import { STAT_ORDER } from "../constants.mjs";
import { SKILL_EDGES } from "./rules.mjs";

/** Classes que o livro indica para quem está começando. */
const BEGINNER_CLASSES = ["Ace Trainer", "Capture Specialist", "Commander", "Coordinator", "Hobbyist", "Mentor"];
const OBSOLETE = /\(Obsolete\)/i;
const SHOWN = 60;
const ANY_GROUP = /^All [A-Z](?: or [A-Z])+ options$/i;
const GROUP_MEMBER = /^([A-Z]):\s*(.+)$/;
const RANKS = ["Untrained", "Novice", "Adept", "Expert", "Master", "Virtuoso"];
/** Nomes em inglês das perícias, como aparecem nos pré-requisitos do compêndio. Os mais longos vêm primeiro. */
const SKILL_NAMES = {
  "General Education": "generalEd",
  "Medicine Education": "medicineEd",
  "Occult Education": "occultEd",
  "Pokémon Education": "pokemonEd",
  "Technology Education": "techEd",
  "Tech Education": "techEd",
  Acrobatics: "acrobatics",
  Athletics: "athletics",
  Charm: "charm",
  Combat: "combat",
  Command: "command",
  Focus: "focus",
  Guile: "guile",
  Intimidation: "intimidate",
  Intimidate: "intimidate",
  Intuition: "intuition",
  Perception: "perception",
  Stealth: "stealth",
  Survival: "survival"
};
const STAT_NAMES = { HP: "hp", Attack: "atk", Defense: "def", "Special Attack": "spatk", "Special Defense": "spdef", Speed: "spd" };
const SKILL_PATTERN = new RegExp(`\\b(?:${Object.keys(SKILL_NAMES).join("|")})(?!\\w)`, "g");
const RANK_PATTERN = new RegExp(`\\b(${RANKS.join("|")}) (?=${Object.keys(SKILL_NAMES).join("|")})`, "g");

const AT_RANK_PATTERN = new RegExp(` at (${RANKS.join("|")})(?: Rank)?(?: or higher)?`, "g");
const COUNT_PATTERN = /\b(One|Two|Three) of\b/g;
const COUNTS = { One: 1, Two: 2, Three: 3 };
const LEVEL_PATTERN = /\bLevel (\d+)\b/g;
const EDUCATION_SKILL = /\bAn Education Skill\b/g;
const VARIANT = /\s*\([^)]*\)\s*$/;

const isClass = entry => entry.keywords?.includes("Class");
const slug = text => text.slugify({ strict: true });

/** Features e Edges que um treinador pode pegar, com os pré-requisitos conferidos pelo PTR. */
export class Catalog {
  #actor;
  #rules;
  #context;

  constructor(actor, rules) {
    this.#actor = actor;
    this.#rules = rules;
    this.#context = rules.buildActorPrereqContext(actor);
  }

  /** Classes que o treinador já tem. */
  get classes() {
    return this.#actor.itemTypes.feat.filter(item => item.system.keywords?.includes("Class"));
  }

  /**
   * @param {object[]} entries
   * @param {{query: string, filter: string, showsLocked: boolean, open: string|null}} state
   */
  features(entries, state) {
    const mine = new Set(this.classes.flatMap(item => [slug(item.name), slug(item.name.replace(VARIANT, ""))]));
    const matches = {
      classes: isClass,
      mine: entry => !isClass(entry) && mine.has(entry.class),
      general: entry => !entry.class && !entry.keywords?.includes("Training"),
      all: () => true
    }[state.filter];
    return this.#list(entries.filter(matches), "feat", state);
  }

  edges(entries, state) {
    return this.#list(entries.filter(entry => !SKILL_EDGES.includes(entry.name)), "edge", state);
  }

  /** Opções de um bônus de nível, que às vezes dispensa os pré-requisitos. O que o treinador já tem sai da lista. */
  bonus(entries, state) {
    const owned = new Set([...this.#actor.itemTypes.feat, ...this.#actor.itemTypes.edge].map(item => item.name.toLowerCase()));
    return entries.filter(entry => entry.repeatable || !owned.has(entry.name.toLowerCase())).map(entry => this.#view(entry, { isMet: true, state }));
  }

  #list(entries, type, state) {
    const owned = new Set(this.#actor.itemTypes[type].map(item => item.name.toLowerCase()));
    const query = state.query.trim().toLowerCase();
    const unique = new Map(entries.filter(entry => !OBSOLETE.test(entry.name)).map(entry => [entry.name, entry]));
    // Algumas classes se dividem em especialidades sem pré-requisito escrito: elas vêm da classe principal.
    const baseOf = entry => (isClass(entry) && !entry.prerequisites?.length && VARIANT.test(entry.name) ? unique.get(entry.name.replace(VARIANT, "")) : null);
    const views = [...unique.values()]
      .filter(entry => (entry.repeatable || !owned.has(entry.name.toLowerCase())) && (!query || entry.name.toLowerCase().includes(query)))
      .map(entry => {
        const base = baseOf(entry);
        const isMet = base ? this.classes.some(item => item.name === base.name) : this.#rules.meetsPrereqsWithContext(entry, this.#context);
        return this.#view(base ? { ...entry, prerequisites: [{ label: base.name }] } : entry, { isMet, state });
      })
      .filter(view => view.isMet || state.showsLocked)
      .sort((a, b) => b.isMet - a.isMet || b.isBeginner - a.isBeginner || a.name.localeCompare(b.name));
    return { entries: views.slice(0, SHOWN), hidden: Math.max(views.length - SHOWN, 0), isEmpty: !views.length };
  }

  #view(entry, { isMet, state }) {
    const className = !isClass(entry) && entry.classPretty ? [entry.classPretty] : [];
    return {
      uuid: entry.uuid,
      name: entry.name,
      img: entry.img,
      isMet,
      isOpen: state.open === entry.uuid,
      isBeginner: isClass(entry) && BEGINNER_CLASSES.includes(entry.name),
      stat: statBonus(entry.keywords),
      requirements: requirementText([...className, ...(entry.prerequisites ?? []).map(({ label }) => label)])
    };
  }
}

/** Atributo que uma Feature soma, das etiquetas como "+Attack or Special Attack". */
function statBonus(keywords = []) {
  const tag = keywords.find(keyword => keyword.startsWith("+"));
  if (!tag) return null;
  const stats = tag.slice(1).split(" or ").map(name => STAT_NAMES[name]).filter(stat => STAT_ORDER.includes(stat));
  return `+1 ${stats.length ? stats.map(stat => game.i18n.localize(`BPTU.Stat.${stat}`)).join(` ${game.i18n.localize("BPTU.Or")} `) : tag.slice(1)}`;
}

/** Junta os pré-requisitos numa frase, com "A" e "B" como alternativas. */
function requirementText(labels) {
  const groups = new Map();
  const common = [];
  for (const label of labels.filter(text => text && text !== "-" && !ANY_GROUP.test(text))) {
    const [, group, text] = GROUP_MEMBER.exec(label) ?? [];
    if (group) groups.set(group, [...(groups.get(group) ?? []), text]);
    else common.push(label);
  }
  const options = [...groups.values()].map(texts => texts.join(", ")).join(` — ${game.i18n.localize("BPTU.Or")} — `);
  return translateRequirement([...common, options].filter(Boolean).join(", "));
}

/** Os compêndios são em inglês, mas o nome das perícias precisa bater com o que a tela mostra. */
function translateRequirement(text) {
  if (game.i18n.lang === "en") return text;
  return text
    .replace(RANK_PATTERN, (_match, rank) => `${game.i18n.format("BPTU.RankIn", { rank: game.i18n.localize(`PTU.Skill${rank}`) })} `)
    .replace(LEVEL_PATTERN, (_match, level) => game.i18n.format("BPTU.LevelNumber", { level }))
    .replace(EDUCATION_SKILL, game.i18n.localize("BPTU.EducationSkill"))
    .replace(COUNT_PATTERN, (_match, count) => game.i18n.format("BPTU.CountOf", { count: COUNTS[count] }))
    .replace(AT_RANK_PATTERN, (_match, rank) => ` ${game.i18n.format("BPTU.AtRank", { rank: game.i18n.localize(`PTU.Skill${rank}`) })}`)
    .replace(SKILL_PATTERN, name => game.i18n.localize(`PTU.Skills.${SKILL_NAMES[name]}`))
    .replace(/ or /g, ` ${game.i18n.localize("BPTU.Or")} `);
}
