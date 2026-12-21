import { setting } from "../settings.mjs";

/** Janelas do PTR feitas na versão antiga do Foundry, que nascem sempre claras e com cores próprias. */
const LEGACY_WINDOWS = ".dice-checks, .ptu.sheet.item, .ptu.sheet.party, .ptu.sheet.dex, .ptu.sheet.combat-xp, .ptu.weather, .ptu.level-up, .ptu.generator, .ptu.drag-in, .ptu.inventory.config, .choice-set-prompt, .ptu-settings-menu, #type-matrix, #migration-summary, #compendium-browser";
/** Janelas do PTR já na versão atual do Foundry: só falta tirar as cores próprias. */
const TOOLS = ".npc-quick-build, .trainer-level-up, .session-end, .gm-control-panel, .roll-inspector, .keyword-rule-dialog";
const PLAIN_CLASSES = ["dialog", "themed", "theme-light", "theme-dark"];
const TABS = ["overview", "details", "rules"];
const LEVEL_UP_TITLE = /^(.+)'s Level Up\. (.+)$/;
const TRAINER_TITLE = /^Level Up: (.+)$/;
/** Onde ficam os rótulos das janelas, longe do que as pessoas escrevem. */
const LABELS = ".window-title, .header-button, .header-bar h3, .move-other-info > span, .item-row > label, .item-row > span, .control-area button, .header-label > span, span.help-text, .combat-xp h3, .combat-xp small, .combat-xp div, .ptu.inventory b, .ptu.inventory .item-name h4, .choice-set-prompt :is(h3, button span), .instructions";
const TOOL_LABELS = ".window-title, h3, h4, th, button, p, summary, label, .user-name, .max-label, .count-badge, .award-summary span, .tlu-summary-bar span, .tlu-remaining, .tlu-bg-mod, .tlu-bonus-choice-label, .tlu-locked-note, option";

/** Faz as janelas antigas do PTR seguirem o tema e o desenho das janelas atuais do Foundry. */
export function registerWindowTheme() {
  if (!setting("windowTheme")) return;
  for (const hook of ["renderApplication", "renderItemSheet", "renderActorConfig"]) Hooks.on(hook, restyle);
  Hooks.on("renderApplicationV2", restyleTool);
}

function restyleTool(app, element) {
  if (!element?.matches(TOOLS)) return;
  element.classList.add("bptu-scope", "bptu-tool");
  translateFixedLabels(element, TOOL_LABELS);
}

function restyle(app) {
  const element = app.element?.[0];
  if (!element || !isLegacyWindow(app, element)) return;
  const isLight = preferredTheme() === "light";
  element.classList.toggle("theme-light", isLight);
  element.classList.toggle("theme-dark", !isLight);
  element.classList.add("bptu-scope", "bptu-window");
  clearBallColors(element);
  labelTabs(element);
  translateFixedLabels(element);
  clearPaintedTabs(element);
  if (element.matches(".ptu.drag-in, .ptu.generator")) app.setPosition({ width: element.matches(".generator") ? 400 : 340 });
  if (element.matches(".dice-checks, .ptu.generator, .ptu.drag-in, .choice-set-prompt")) app.setPosition({ height: "auto" });
}

/** Diálogos simples entram também; os que têm classe própria são de outros módulos e ficam como estão. */
function isLegacyWindow(app, element) {
  const isPlainDialog = app instanceof foundry.appv1.api.Dialog && app.options.classes.every(name => PLAIN_CLASSES.includes(name));
  return isPlainDialog || app.constructor.name === "ActorConfig" || element.matches(LEGACY_WINDOWS);
}

function preferredTheme() {
  const { applications, interface: panels } = game.settings.get("core", "uiConfig").colorScheme ?? {};
  return applications || panels || (document.body.classList.contains("theme-light") ? "light" : "dark");
}

/** As faixas coloridas vêm de classes de Pokébola, que pintam com !important. */
function clearBallColors(element) {
  for (const painted of element.querySelectorAll(".ball-themes")) {
    painted.classList.remove(...[...painted.classList].filter(name => name.startsWith("ball-theme")));
  }
}

/** As abas das fichas de item só tinham ícone. */
function labelTabs(element) {
  for (const tab of element.querySelectorAll(".sheet-tabs .item[data-tab]")) {
    if (!TABS.includes(tab.dataset.tab) || tab.querySelector("span")) continue;
    const label = document.createElement("span");
    label.textContent = game.i18n.localize(`BPTU.ItemTab.${tab.dataset.tab}`);
    tab.append(label);
  }
}

/** Alguns rótulos o PTR escreve direto no modelo, sem passar pela tradução. */
function translateFixedLabels(element, labels = LABELS) {
  for (const label of element.querySelectorAll(labels)) {
    for (const node of label.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) node.data = translateFixed(node.data);
    }
  }
  for (const field of element.querySelectorAll("input[placeholder]")) field.placeholder = translateFixed(field.placeholder);
  for (const field of element.querySelectorAll("[data-placeholder]")) field.dataset.placeholder = translateFixed(field.dataset.placeholder);
}

function translateFixed(raw) {
  const text = raw.trim();
  const [, name, levels] = LEVEL_UP_TITLE.exec(text) ?? [];
  if (levels) return game.i18n.format("BPTU.LevelUp.title", { name, levels });
  const [, trainer] = TRAINER_TITLE.exec(text) ?? [];
  if (trainer) return game.i18n.format("BPTU.LevelUp.trainer", { name: trainer });
  const [count] = /\d+/.exec(text) ?? [];
  const key = `BPTU.Fixed.${text.replace(/\d+/, "n").slugify({ strict: true }).replace(/-+/g, "-").replace(/^-|-$/g, "")}`;
  return text && game.i18n.has(key, false) ? raw.replace(text, game.i18n.format(key, { n: count })) : raw;
}

/** O navegador pinta as abas com !important, que só um estilo no próprio elemento consegue desfazer. */
function clearPaintedTabs(element) {
  for (const tab of element.querySelectorAll(".content-box > nav a")) tab.style.setProperty("background", "none", "important");
}
