/**
 * Texto com número, no singular ou no plural do idioma do cliente. A chave tem as variantes `one` e `other`.
 * @param {string} key
 * @param {number} count
 * @param {object} [data]
 */
export function countText(key, count, data = {}) {
  const form = new Intl.PluralRules(game.i18n.lang).select(Math.abs(count)) === "one" ? "one" : "other";
  return game.i18n.format(`${key}.${form}`, { count, ...data });
}

/**
 * Texto corrido de um efeito, sem marcação, para as prévias dos cartões.
 * @param {string} text
 */
export function plainText(text) {
  const unlinked = String(text ?? "")
    .replace(/@\w+\[[^\]]*\]\{([^}]*)\}/g, "$1")
    .replace(/@\w+\[([^\]|]*)[^\]]*\]/g, "$1")
    .replace(/<\/?(?:br|p|li|div|hr)[^>]*>/g, " ");
  return new DOMParser().parseFromString(unlinked, "text/html").body.textContent.replace(/\s+/g, " ").trim();
}

/**
 * Efeito de um item com os links do Foundry e as quebras de linha.
 * @param {Item} item
 */
export async function enrichEffect(item) {
  const raw = item.system.effect || item.system.snippet || "";
  const reference = item.referenceEffect ? `\n@UUID[${item.referenceEffect}]` : "";
  const html = `${raw}${reference}`.trim().replace(/\\n|\r\n|\n/g, "<br>");
  return foundry.applications.ux.TextEditor.implementation.enrichHTML(html, { relativeTo: item });
}

/**
 * Lista de onde vem cada parte de um valor, para o balão de ajuda.
 * @param {Actor} actor
 * @param {string} path
 */
export function originsHtml(actor, path) {
  const entries = Object.values(foundry.utils.getProperty(actor.origins ?? {}, path) ?? {}).filter(entry => entry?.value !== undefined);
  if (!entries.length) return "";
  const rows = entries.map(({ source, sourceId, mode, value }) => {
    const label = source || fromUuidSync(sourceId ?? "")?.name || "—";
    const amount = mode === "add" ? `${value >= 0 ? "+" : ""}${value}` : mode === "multiply" ? `×${value}` : String(value);
    return `<li><span>${foundry.utils.escapeHTML(String(label))}</span><b>${foundry.utils.escapeHTML(amount)}</b></li>`;
  });
  return `<ul class="bptu-origins">${rows.join("")}</ul>`;
}
