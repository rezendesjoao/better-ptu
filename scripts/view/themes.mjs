import { ballImage, ballTheme } from "./actor.mjs";

/** Pokébolas que o PTR tem como item, mas sem cores de tema. */
const EXTRA_PALETTES = {
  "Dream Ball": ["#d987c4", "#7d4a92"],
  "Luxury Ball": ["#6b5a3c", "#26211b"],
  "Quick Ball": ["#4aa0df", "#c79a12"],
  "Net Ball": ["#2fa7b0", "#13404f"],
  "Nest Ball": ["#7fae3c", "#3f5c1c"],
  "Timer Ball": ["#c9524a", "#33363d"],
  "Moon Ball": ["#3f6fae", "#1c2746"],
  "Love Ball": ["#f08ab4", "#b33a6c"]
};
const DEFAULT_PALETTE = ["#ff5546", "#b3200f"];

/** Pokébolas que servem de tema, com a cor clara e a cor de base de cada uma. */
function palettes() {
  const fromSystem = Object.entries(CONFIG.PTU.data.sheetThemes.styles)
    .filter(([name]) => name !== "default")
    .map(([name, style]) => [name, [style.topLightColor, style.backgroundColor]]);
  return new Map([["Basic Ball", DEFAULT_PALETTE], ...fromSystem, ...Object.entries(EXTRA_PALETTES)]);
}

const themeId = name => (name === "Basic Ball" ? "default" : name.toLowerCase().replace(" ball", ""));

const paletteStyle = ([light, base]) => `--type: ${light}; --type-b: ${base}`;

/**
 * Cores da ficha de um treinador.
 * @param {Actor} actor
 */
export function themeOf(actor) {
  const id = ballTheme(actor);
  const [name, palette] = [...palettes()].find(([ball]) => themeId(ball) === id) ?? ["Basic Ball", DEFAULT_PALETTE];
  return { id, style: paletteStyle(palette), image: ballImage(name) };
}

/**
 * Temas para escolher na ficha.
 * @param {Actor} actor
 */
export function ballThemes(actor) {
  const current = ballTheme(actor);
  return [...palettes()].map(([name, palette]) => ({
    id: themeId(name),
    name,
    image: ballImage(name),
    style: paletteStyle(palette),
    isCurrent: themeId(name) === current
  }));
}
