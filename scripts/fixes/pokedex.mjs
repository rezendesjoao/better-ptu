const PACKS = "compendiumBrowserPacks";

/**
 * A Pokédex do PTR só carrega depois que alguém salva os ajustes do navegador de compêndios.
 * Num mundo em que isso nunca aconteceu, o Mestre grava os ajustes que o navegador já usa.
 */
export async function preparePokedex() {
  if (!game.user.isActiveGM || game.settings.get("ptu", PACKS)?.species) return;
  const packs = game.ptu.compendiumBrowser?.settings;
  if (packs?.species) await game.settings.set("ptu", PACKS, packs);
}
