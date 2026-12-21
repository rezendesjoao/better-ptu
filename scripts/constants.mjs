/** Identificador do módulo, igual ao nome da pasta. */
export const MODULE_ID = "better-ptu";

/** Raiz dos recursos estáticos do sistema PTR. */
export const SYSTEM_STATIC = "systems/ptu/static";

/** Quantos Pokémon cabem na equipe. */
export const PARTY_SIZE = 6;

/** Limites dos estágios de combate. */
export const STAGE_LIMIT = 6;

/** Os seis atributos, na ordem do hexágono dos jogos, em sentido horário a partir do topo. */
export const STATS = [
  { key: "hp", icon: "fa-heart" },
  { key: "atk", icon: "fa-hand-fist" },
  { key: "def", icon: "fa-shield" },
  { key: "spd", icon: "fa-wind" },
  { key: "spdef", icon: "fa-shield-halved" },
  { key: "spatk", icon: "fa-wand-sparkles" }
];

/** A ordem de leitura dos atributos nas tabelas. */
export const STAT_ORDER = ["hp", "atk", "def", "spatk", "spdef", "spd"];

/** Ícone de cada perícia. */
export const SKILL_ICONS = {
  acrobatics: "fa-person-running",
  athletics: "fa-dumbbell",
  charm: "fa-face-smile-hearts",
  combat: "fa-hand-fist",
  command: "fa-bullhorn",
  generalEd: "fa-book-open",
  medicineEd: "fa-kit-medical",
  occultEd: "fa-ghost",
  pokemonEd: "fa-paw",
  techEd: "fa-microchip",
  focus: "fa-bullseye",
  guile: "fa-masks-theater",
  intimidate: "fa-face-angry",
  intuition: "fa-lightbulb",
  perception: "fa-eye",
  stealth: "fa-user-ninja",
  survival: "fa-campground"
};

/** Capacidades numéricas exibidas como cartões, com o ícone de cada uma. */
export const CAPABILITY_ICONS = {
  overland: "fa-shoe-prints",
  swim: "fa-person-swimming",
  sky: "fa-dove",
  levitate: "fa-feather",
  burrow: "fa-mound",
  teleporter: "fa-transporter",
  highJump: "fa-arrow-up-from-line",
  longJump: "fa-arrow-right-long-to-line",
  power: "fa-weight-hanging",
  throwingRange: "fa-baseball",
  weightClass: "fa-scale-balanced"
};

/** Caminho de um template do módulo. */
export const templatePath = name => `modules/${MODULE_ID}/templates/${name}.hbs`;
