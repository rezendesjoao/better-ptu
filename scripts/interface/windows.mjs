import { setting } from "../settings.mjs";

/** Janelas do PTR feitas na versão antiga do Foundry, que nascem sempre claras e com cores próprias. */
const LEGACY_WINDOWS = ".dice-checks, .ptu.sheet.item, .ptu.sheet.party, #compendium-browser";
const TABS = ["overview", "details", "rules"];
/** Onde ficam os rótulos das janelas, longe do que as pessoas escrevem. */
const LABELS = ".header-button, .move-other-info > span, .item-row > label, .item-row > span, .control-area button";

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
  labelTabs(element);
  translateFixedLabels(element);
  clearPaintedTabs(element);
  if (element.matches(".dice-checks")) app.setPosition({ height: "auto" });
}

function preferredTheme() {
  const { applications, interface: panels } = game.settings.get("core", "uiConfig").colorScheme ?? {};
  return applications || panels || (document.body.classList.contains("theme-light") ? "light" : "dark");
}

/** As abas das fichas de item só tinham ícone, pintado pela cor de uma Pokébola. */
function labelTabs(element) {
  for (const tab of element.querySelectorAll(".sheet-tabs .item[data-tab]")) {
    tab.classList.remove("ball-themes", "ball-theme-nest");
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
      const text = node.nodeType === Node.TEXT_NODE ? node.data.trim() : "";
      const key = `BPTU.Fixed.${text.slugify()}`;
      if (text && game.i18n.has(key, false)) node.data = node.data.replace(text, game.i18n.localize(key));
    }
  }
}

/** O navegador pinta as abas com !important, que só um estilo no próprio elemento consegue desfazer. */
function clearPaintedTabs(element) {
  for (const tab of element.querySelectorAll(".content-box > nav a")) tab.style.setProperty("background", "none", "important");
}
