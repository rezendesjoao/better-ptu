import { setting } from "../settings.mjs";

/** Janelas do PTR feitas na versão antiga do Foundry, que nascem sempre claras e com cores próprias. */
const LEGACY_WINDOWS = ".dice-checks, .ptu.sheet.item, .ptu.sheet.party, .ptu.sheet.dex, .ptu.sheet.combat-xp, .ptu.weather, .ptu.level-up, #compendium-browser";
const TABS = ["overview", "details", "rules"];
const LEVEL_UP_TITLE = /^(.+)'s Level Up\. (.+)$/;
/** Onde ficam os rótulos das janelas, longe do que as pessoas escrevem. */
const LABELS = ".window-title, .header-button, .header-bar h3, .move-other-info > span, .item-row > label, .item-row > span, .control-area button, .header-label > span, span.help-text, .combat-xp h3, .combat-xp small, .combat-xp div";

/** Faz as janelas antigas do PTR seguirem o tema e o desenho das janelas atuais do Foundry. */
export function registerWindowTheme() {
  if (!setting("windowTheme")) return;
  for (const hook of ["renderApplication", "renderItemSheet"]) Hooks.on(hook, restyle);
}

function restyle(app) {
  const element = app.element?.[0];
  if (!element?.matches(LEGACY_WINDOWS)) return;
  const isLight = preferredTheme() === "light";
  element.classList.toggle("theme-light", isLight);
  element.classList.toggle("theme-dark", !isLight);
  element.classList.add("bptu-scope", "bptu-window");
  clearBallColors(element);
  labelTabs(element);
  translateFixedLabels(element);
  clearPaintedTabs(element);
  if (element.matches(".dice-checks")) app.setPosition({ height: "auto" });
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
function translateFixedLabels(element) {
  for (const label of element.querySelectorAll(LABELS)) {
    for (const node of label.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) node.data = translateFixed(node.data);
    }
  }
  for (const field of element.querySelectorAll("input[placeholder]")) field.placeholder = translateFixed(field.placeholder);
}

function translateFixed(raw) {
  const text = raw.trim();
  const [, name, levels] = LEVEL_UP_TITLE.exec(text) ?? [];
  if (levels) return game.i18n.format("BPTU.LevelUp.title", { name, levels });
  const key = `BPTU.Fixed.${text.slugify({ strict: true })}`;
  return text && game.i18n.has(key, false) ? raw.replace(text, game.i18n.localize(key)) : raw;
}

/** O navegador pinta as abas com !important, que só um estilo no próprio elemento consegue desfazer. */
function clearPaintedTabs(element) {
  for (const tab of element.querySelectorAll(".content-box > nav a")) tab.style.setProperty("background", "none", "important");
}
