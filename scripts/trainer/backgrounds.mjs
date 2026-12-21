/** Antecedentes de exemplo do livro do PTR. Quando o livro dá duas opções, vale a primeira, e o jogador ajusta. */
export const BACKGROUNDS = [
  { id: "pretty", adept: "charm", novice: "command", pathetic: ["combat", "intimidate", "perception"] },
  { id: "bookworm", adept: "generalEd", novice: "pokemonEd", pathetic: ["athletics", "acrobatics", "combat"] },
  { id: "hermit", adept: "occultEd", novice: "perception", pathetic: ["charm", "guile", "intuition"] },
  { id: "fitness", adept: "athletics", novice: "acrobatics", pathetic: ["guile", "intuition", "focus"] },
  { id: "oldTimer", adept: "focus", novice: "intuition", pathetic: ["acrobatics", "combat", "techEd"] },
  { id: "quick", adept: "acrobatics", novice: "guile", pathetic: ["athletics", "intimidate", "command"] },
  { id: "rough", adept: "combat", novice: "intimidate", pathetic: ["charm", "guile", "perception"] },
  { id: "silver", adept: "guile", novice: "charm", pathetic: ["athletics", "combat", "survival"] },
  { id: "street", adept: "guile", novice: "stealth", pathetic: ["focus", "generalEd", "survival"] },
  { id: "nerd", adept: "techEd", novice: "guile", pathetic: ["charm", "intimidate", "intuition"] },
  { id: "wild", adept: "survival", novice: "athletics", pathetic: ["generalEd", "techEd", "medicineEd"] }
];

/** Os cinco lugares do antecedente, na ordem em que o assistente pergunta. */
export const BACKGROUND_SLOTS = [
  { id: "adept", path: "adept", rank: "adept" },
  { id: "novice", path: "novice", rank: "novice" },
  { id: "one", path: "pathetic.one", rank: "pathetic" },
  { id: "two", path: "pathetic.two", rank: "pathetic" },
  { id: "three", path: "pathetic.three", rank: "pathetic" }
];

/**
 * O que está escolhido em cada lugar.
 * @param {Actor} actor
 */
export const backgroundOf = actor =>
  BACKGROUND_SLOTS.map(slot => {
    const value = foundry.utils.getProperty(actor._source.system.background ?? {}, slot.path);
    return { ...slot, skill: value && value !== "blank" ? value : null };
  });

/** Atualização da ficha para um antecedente de exemplo. */
export const backgroundUpdate = ({ adept, novice, pathetic }) => ({
  "system.background.adept": adept,
  "system.background.novice": novice,
  "system.background.pathetic": { one: pathetic[0], two: pathetic[1], three: pathetic[2] }
});
