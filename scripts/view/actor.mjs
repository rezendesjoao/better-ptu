import { CAPABILITY_ICONS, MODULE_ID, STATS, STAT_ORDER, SYSTEM_STATIC } from "../constants.mjs";
import { actorTypes } from "./types.mjs";

const HIGH_HEALTH = 50;
const MID_HEALTH = 20;
const NATURE_STATS = {
  HP: "hp",
  Attack: "atk",
  Defense: "def",
  "Special Attack": "spatk",
  "Special Defense": "spdef",
  Speed: "spd"
};

/** Faixa de cor da barra de vida, como nos jogos. */
export function healthTier(percent) {
  if (percent <= 0) return "empty";
  if (percent <= MID_HEALTH) return "low";
  return percent <= HIGH_HEALTH ? "mid" : "high";
}

/**
 * Vida de um ator. A barra usa o total sem ferimentos, para mostrar quanto os ferimentos tiraram.
 * @param {Actor} actor
 */
export function healthView(actor) {
  const { health, tempHp } = actor.system;
  const max = Math.max(Number(health.max) || 0, 1);
  const total = Math.max(Number(health.total) || max, max);
  const value = Number(health.value) || 0;
  const percent = Math.clamp(Math.round((value / max) * 100), 0, 100);
  return {
    value,
    max: Number(health.max) || 0,
    total,
    percent,
    tier: healthTier(percent),
    bar: Math.clamp((value / total) * 100, 0, 100),
    lost: Math.clamp(((total - max) / total) * 100, 0, 100),
    temp: Number(tempHp?.value) || 0,
    injuries: Number(health.injuries) || 0,
    tick: health.tick ?? Math.floor(total / 10),
    fainted: value <= 0
  };
}

/**
 * Este usuário pode ver a vida deste ator? Vale a permissão da ficha ou a barra que o Mestre deixou à vista no token.
 * @param {Actor} actor
 * @param {TokenDocument} [token]
 */
export function canSeeHealth(actor, token) {
  const { ALWAYS, HOVER } = CONST.TOKEN_DISPLAY_MODES;
  return game.user.isGM || actor.testUserPermission(game.user, "OBSERVER") || [ALWAYS, HOVER].includes(token?.displayBars);
}

/** Nome de um ator no mapa, escondido de quem não pode ler o nome do token nem a ficha. */
export function visibleName(actor, token) {
  if (!token) return actor.name;
  const { ALWAYS, HOVER } = CONST.TOKEN_DISPLAY_MODES;
  return [ALWAYS, HOVER].includes(token.displayName) || actor.testUserPermission(game.user, "OBSERVER") ? token.name : "???";
}

/** Experiência de um Pokémon conforme a regra de avanço do mundo. */
export function experienceView(actor) {
  const { level } = actor.system;
  const mode = game.settings.get("ptu", "variant.pokemonAdvancement");
  const previous = CONFIG.PTU.data.levelProgression[level.current] ?? 0;
  const span = Math.max((level.expTillNextLevel ?? 0) - previous, 1);
  return {
    mode,
    value: level.exp ?? 0,
    next: level.expTillNextLevel ?? 0,
    missing: Math.max((level.expTillNextLevel ?? 0) - (level.exp ?? 0), 0),
    percent: Math.clamp(Math.round((((level.exp ?? 0) - previous) / span) * 100), 0, 100),
    pending: level.pendingExp ?? 0,
    milestones: level.milestones ?? 0,
    canLevelUp: mode === "level-tied" && level.current < level.softCap,
    softCap: level.softCap
  };
}

/** Gênero normalizado, seja qual for o idioma em que a ficha foi gerada. */
export function genderOf(actor) {
  const text = String(actor.system.gender ?? actor.system.sex ?? "").trim().toLowerCase();
  if (/^(male|macho|m)$/.test(text)) return "male";
  if (/^(female|f[eê]mea|f)$/.test(text)) return "female";
  return "none";
}

/** Imagem da Pokébola em que o Pokémon foi capturado. */
export function ballImage(name) {
  const slug = String(name || "Basic Ball").trim().toLowerCase().replace(/^pok[eé] ?ball$/, "basic ball");
  const file = /ball/.test(slug) ? slug : `${slug} ball`;
  return `${SYSTEM_STATIC}/images/item_icons/${file}.webp`;
}

/** Nome no idioma do cliente: os compêndios do PTR só existem em inglês. */
function conditionName({ slug, name }) {
  const key = CONFIG.statusEffects.find(effect => effect.id === slug)?.name;
  return key && game.i18n.has(key) ? game.i18n.localize(key) : name;
}

/** Condições ativas, sem repetir a mesma quando há cópias. */
export function conditionViews(actor) {
  const seen = new Map();
  for (const condition of actor.conditions ?? []) {
    if (seen.has(condition.slug)) continue;
    seen.set(condition.slug, {
      id: condition.id,
      slug: condition.slug,
      name: conditionName(condition),
      img: condition.img,
      value: condition.system.value?.value ?? null,
      persistent: condition.persistent ?? false,
      stored: actor.items.has(condition.id)
    });
  }
  return [...seen.values()];
}

/** Efeitos temporários guardados na ficha. */
export const effectViews = actor =>
  (actor.itemTypes.effect ?? []).map(effect => ({ id: effect.id, name: effect.name, img: effect.img }));

/** Atributos que a natureza sobe e desce. */
export function natureView(actor) {
  const nature = actor.system.nature?.value;
  const [up, down] = CONFIG.PTU.data.natureData[nature] ?? [];
  const isNeutral = !up || up === down;
  return { name: nature, up: isNeutral ? null : NATURE_STATS[up], down: isNeutral ? null : NATURE_STATS[down] };
}

/**
 * Linhas da tabela de atributos.
 * @param {Actor} actor
 */
export function statViews(actor) {
  const { stats } = actor.system;
  const nature = actor.type === "pokemon" ? natureView(actor) : {};
  const highest = Math.max(...STAT_ORDER.map(key => stats[key]?.total ?? 0), 1);
  const icons = Object.fromEntries(STATS.map(stat => [stat.key, stat.icon]));
  return STAT_ORDER.map(key => {
    const stat = stats[key];
    const stage = Number(stat.stage?.total) || 0;
    return {
      key,
      icon: icons[key],
      label: game.i18n.localize(`BPTU.Stat.${key}`),
      base: stat.value,
      levelUp: stat.levelUp,
      bonus: (Number(stat.mod?.value) || 0) + (Number(stat.mod?.mod) || 0),
      ownBonus: Number(stat.mod?.value) || 0,
      hasStage: stat.stage !== undefined,
      stage,
      ownStage: Number(stat.stage?.value) || 0,
      stageText: stage > 0 ? `+${stage}` : String(stage),
      total: stat.total,
      percent: Math.round((stat.total / highest) * 100),
      nature: nature.up === key ? "up" : nature.down === key ? "down" : null
    };
  });
}

/** Só os deslocamentos que o ator tem. */
export function movementViews(capabilities) {
  return ["overland", "swim", "sky", "levitate", "burrow", "teleporter"]
    .filter(key => Number(capabilities?.[key]) > 0)
    .map(key => ({ key, icon: CAPABILITY_ICONS[key], value: capabilities[key], label: game.i18n.localize(`BPTU.Capability.${key}`) }));
}

/** As três evasões. */
export const evasionViews = actor => ["physical", "special", "speed"].map(key => ({ key, value: actor.system.evasion?.[key] ?? 0, label: game.i18n.localize(`BPTU.Evasion.${key}`) }));

/**
 * Pontos do hexágono de atributos em coordenadas de SVG, com raio 100.
 * @param {Actor} actor
 */
export function radarView(actor) {
  const { stats } = actor.system;
  const peak = Math.max(...STATS.map(({ key }) => stats[key]?.total ?? 0), 10);
  const point = (index, radius) => {
    const angle = (Math.PI / 3) * index - Math.PI / 2;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius].map(n => n.toFixed(1)).join(",");
  };
  const shape = read => STATS.map(({ key }, i) => point(i, 12 + (Math.max(read(stats[key]) ?? 0, 0) / peak) * 80)).join(" ");
  return {
    total: shape(stat => stat?.total),
    base: shape(stat => stat?.value),
    rings: [34, 63, 92].map(radius => STATS.map((_stat, i) => point(i, radius)).join(" ")),
    axes: STATS.map((_stat, i) => ({ end: point(i, 92) })),
    labels: STATS.map(({ key }, i) => {
      const [x, y] = point(i, 112).split(",");
      return { x, y, key, text: game.i18n.localize(`BPTU.StatShort.${key}`), value: stats[key]?.total };
    })
  };
}

/**
 * Resumo de um ator, usado na ficha, na equipe, no painel e no combate.
 * @param {Actor} actor
 */
export function actorView(actor) {
  const types = actorTypes(actor);
  const isPokemon = actor.type === "pokemon";
  return {
    id: actor.id,
    uuid: actor.uuid,
    name: actor.name,
    img: actor.img,
    isPokemon,
    isOwner: actor.isOwner,
    level: actor.system.level?.current ?? 1,
    types,
    primary: types[0]?.id ?? "untyped",
    secondary: types[1]?.id ?? types[0]?.id ?? "untyped",
    species: isPokemon ? actor.species?.name ?? "" : "",
    gender: genderOf(actor),
    isShiny: !!actor.system.shiny,
    ball: isPokemon ? ballImage(actor.system.pokeball) : null,
    health: healthView(actor),
    experience: isPokemon ? experienceView(actor) : null,
    conditions: conditionViews(actor)
  };
}

/** Cor de destaque escolhida para um treinador, pela Pokébola do tema dele. */
export function ballTheme(actor) {
  const chosen = String(actor.flags?.ptu?.theme || actor.getFlag(MODULE_ID, "ball") || "default").toLowerCase().trim();
  return chosen === "basic" || chosen === "poke" ? "default" : chosen;
}
