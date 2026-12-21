/** Condições que aparecem primeiro no seletor, na ordem dos jogos. */
const FREQUENT = ["burned", "poisoned", "badly-poisoned", "paralysis", "sleep", "frozen", "confused", "flinch", "infatuation", "fainted"];

/** Todas as condições do PTR, as mais usadas primeiro. */
export function conditionChoices(actor) {
  const owned = new Set([...(actor?.conditions ?? [])].map(condition => condition.slug));
  const rank = id => (FREQUENT.includes(id) ? FREQUENT.indexOf(id) : FREQUENT.length);
  return CONFIG.statusEffects
    .map(effect => ({ slug: effect.id, name: game.i18n.localize(effect.name), img: effect.img ?? effect.icon, isActive: owned.has(effect.id) }))
    .sort((a, b) => rank(a.slug) - rank(b.slug) || a.name.localeCompare(b.name, game.i18n.lang));
}

/** Liga ou desliga uma condição no ator, pelo mesmo caminho do menu do token. */
export async function toggleCondition(actor, slug) {
  const owned = actor.items.filter(item => item.type === "condition" && item.slug === slug);
  if (owned.length) return actor.deleteEmbeddedDocuments("Item", owned.map(item => item.id));
  const effect = CONFIG.statusEffects.find(status => status.id === slug);
  const sources = await CONFIG.PTU.Item.documentClasses.condition.FromEffects([effect]);
  return actor.createEmbeddedDocuments("Item", sources);
}
