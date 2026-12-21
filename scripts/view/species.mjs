/** Nível mínimo escrito numa condição de evolução do PTR, como "self:level:15+". */
export function levelFromPredicate(predicate) {
  const match = /self:level:(\d+)/.exec(JSON.stringify(predicate ?? []));
  return match ? Number(match[1]) : null;
}

/**
 * Linha evolutiva com a imagem de cada espécie.
 * @param {Actor} actor
 */
export async function evolutionLine(actor) {
  const { species } = actor;
  const stages = species?.system.evolutions ?? [];
  if (stages.length < 2) return [];
  return Promise.all(
    stages.map(async stage => {
      const document = await fromUuid(stage.uuid);
      const level = levelFromPredicate(stage.predicate) ?? stage.level ?? null;
      return {
        uuid: stage.uuid,
        name: document?.name ?? stage.slug,
        img: await speciesImage(document),
        level: level > 1 ? level : null,
        note: stage.requirementsDescription ?? "",
        isCurrent: stage.slug === species.slug
      };
    })
  );
}

/** O PTR procura o desenho com vários pedidos ao servidor; guardar evita repetir a busca. */
const images = new Map();

/** Imagem de uma espécie: o desenho do PTR com o número da Pokédex ou, na falta dele, a do item. */
export async function speciesImage(species) {
  if (!species) return "icons/svg/mystery-man.svg";
  if (!images.has(species.uuid)) images.set(species.uuid, game.ptu.species.generator.getImage(species).catch(() => null));
  return (await images.get(species.uuid)) || species.img;
}
