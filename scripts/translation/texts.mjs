import { setting } from "../settings.mjs";

/** Links, rolagens e marcações, que ficam iguais no texto traduzido. */
const MARKUP = /@\w+\[[^\]]*\](?:\{[^}]*\})?|\[\[.*?\]\]\]?(?:\{[^}]*\})?|<\/?[a-zA-Z][^>]*>|&\w+;/g;
const PLACEHOLDER = /⟦(\d+)⟧/g;
const LINE_BREAK = /(\r\n|\\n|\n)/;
/** Nota que o PTR junta ao efeito aplicado por outro item. */
const APPLIED_NOTE = /<blockquote>Applied by (.*) from (.*)<\/blockquote>$/;
const LINK_LABEL = /\{([^}]*)\}$/;
/** Só estes compêndios têm condições; em outros, "Curse" e "Rage" são golpes. */
const CONDITION_LINK = /^@UUID\[Compendium\.ptu\.(?:effects|references|journals)\./;
const SHOWN_FIELDS = ["effect", "snippet"];

const cache = new Map();
let table = null;
let conditions = null;

/** A tabela vem no arquivo de idioma, então só existe para quem usa o Foundry em português. */
const texts = () => (table ??= game.i18n.translations.BPTU?.Text ?? {});

/**
 * Mostra os textos de regra no idioma do cliente. O item guardado continua em inglês: só o que a tela lê é trocado,
 * e por isso a tradução vale também para o que já está nas fichas.
 */
export function registerTextTranslation() {
  if (!setting("translateTexts")) return;
  const { prototype } = CONFIG.PTU.Item.documentClass;
  const { prepareData } = prototype;
  prototype.prepareData = function (...args) {
    const result = prepareData.apply(this, args);
    for (const field of SHOWN_FIELDS) if (this.system?.[field]) this.system[field] = translateText(this.system[field]);
    return result;
  };
  Hooks.on("renderItemSheet", showOriginalInFields);
}

/**
 * Traduz um texto dos compêndios linha a linha. O que não está na tabela, como o que a mesa escreveu, fica como está.
 * @param {string} text
 */
export function translateText(text) {
  if (typeof text !== "string" || !setting("translateTexts")) return text;
  if (!cache.has(text)) cache.set(text, translate(text));
  return cache.get(text);
}

function translate(text) {
  const [note, item, actor] = APPLIED_NOTE.exec(text) ?? [];
  const body = note ? text.slice(0, -note.length) : text;
  const translated = body.split(LINE_BREAK).map(translateLine).join("");
  return note ? `${translated}<blockquote>${game.i18n.format("BPTU.AppliedBy", { item, actor })}</blockquote>` : translated;
}

function translateLine(line) {
  const markup = [];
  const plain = normalize(line.replace(MARKUP, match => `⟦${markup.push(match)}⟧`));
  const translation = texts()[keyOf(plain)];
  return translation ? translation.replace(PLACEHOLDER, (_match, index) => nameCondition(markup[index - 1] ?? "")) : line;
}

/** O nome das condições é o único título que muda, para bater com o que a ficha mostra. */
function nameCondition(markup) {
  if (!CONDITION_LINK.test(markup)) return markup;
  return markup.replace(LINK_LABEL, (match, label) => (conditionNames().has(label.toLowerCase()) ? `{${conditionNames().get(label.toLowerCase())}}` : match));
}

const conditionNames = () => (conditions ??= new Map(Object.entries(game.i18n.translations.BPTU?.ConditionLink ?? {})));

/** Aspas, espaços e apóstrofos variam entre versões do compêndio sem mudar o texto. */
const normalize = line => line.replace(/\u00a0/g, " ").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();

/** Impressão digital curta de uma linha (cyrb53), a chave dela na tabela. */
function keyOf(text) {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** O campo de edição mostra o texto guardado; se mostrasse a tradução, salvar outro campo gravaria ela no item. */
function showOriginalInFields(sheet) {
  for (const field of SHOWN_FIELDS) {
    const area = sheet.element?.[0]?.querySelector(`textarea[name="system.${field}"]`);
    if (area) area.value = sheet.item._source.system[field] ?? "";
  }
}
