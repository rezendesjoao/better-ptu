import { captureChance } from "../capture/odds.mjs";
import { conditionChoices, toggleCondition } from "../conditions.mjs";
import { MODULE_ID, STAGE_LIMIT, templatePath } from "../constants.mjs";
import { focusToken, recall, sendOut, tokenOnField } from "../party/field.mjs";
import { partyOf, trainerOf } from "../party/party.mjs";
import { readRelative } from "../sheets/fields.mjs";
import { setting } from "../settings.mjs";
import { actorView, canSeeHealth, evasionViews, movementViews, statViews, visibleName } from "../view/actor.mjs";
import { findItem, itemView, maneuverId, moveName, moveView } from "../view/items.mjs";
import { pocketId } from "../view/pockets.mjs";
import { skillViews } from "../view/skills.mjs";
import { translateText } from "../translation/texts.mjs";
import { enrichEffect } from "../view/text.mjs";
import { themeOf } from "../view/themes.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const { ContextMenu } = foundry.applications.ux;

const EDGE_GAP = 12;
const HOTBAR_GAP = 10;
/** Folga que o Foundry já deixa embaixo da coluna do chat. */
const CHAT_MARGIN = 6;
/** Abas do painel e os atores que têm cada uma. */
const TABS = {
  moves: ["pokemon", "character"],
  maneuvers: ["pokemon", "character"],
  bag: ["character"],
  talents: ["pokemon", "character"],
  skills: ["pokemon", "character"],
  stages: ["pokemon", "character"]
};
const USABLE_POCKETS = ["Medical", "Food"];
const MANEUVER_ICONS = {
  push: "fa-hand",
  sprint: "fa-person-running",
  manipulate: "fa-masks-theater",
  disengage: "fa-person-walking-arrow-right",
  "intercept-melee": "fa-shield",
  "intercept-ranged": "fa-bullseye-arrow",
  grapple: "fa-people-pulling",
  disarm: "fa-hand-back-fist",
  "attack-of-opportunity": "fa-bolt",
  "dirty-trick": "fa-user-ninja",
  trip: "fa-person-falling",
  hide: "fa-eye-slash"
};

/** Painel de batalha do canto direito, no lugar do painel de token do PTR. */
export class BattlePanel extends HandlebarsApplicationMixin(ApplicationV2) {
  /** @inheritDoc */
  static DEFAULT_OPTIONS = {
    id: "bptu-panel",
    classes: ["bptu-scope", "bptu-panel"],
    window: { frame: false, positioned: false },
    actions: {
      condition: BattlePanel.#onCondition,
      dex: BattlePanel.#onDex,
      endTurn: BattlePanel.#onEndTurn,
      minimize: BattlePanel.#onMinimize,
      openParty: BattlePanel.#onOpenParty,
      openSheet: BattlePanel.#onOpenSheet,
      partner: BattlePanel.#onPartner,
      recall: BattlePanel.#onRecall,
      save: BattlePanel.#onSave,
      showTab: BattlePanel.#onShowTab,
      skill: BattlePanel.#onSkill,
      stage: BattlePanel.#onStage,
      use: BattlePanel.#onUse
    }
  };

  /** @override */
  static PARTS = { main: { template: templatePath("panel/panel"), scrollable: [".bptu-panel__body"] } };

  /** Pede uma nova renderização; o PTR chama isto a cada mudança de seleção, alvo ou dado. */
  refresh = foundry.utils.debounce(() => this.#update(), 60);

  #shownHealth = new Map();

  /** Token selecionado. */
  get token() {
    return canvas.tokens?.controlled[0]?.document ?? null;
  }

  /** Ator do token selecionado ou, sem seleção, o personagem do jogador. */
  get actor() {
    return this.token?.actor ?? game.user.character ?? null;
  }

  get #state() {
    return setting("panelState");
  }

  get #activeTab() {
    const tab = this.#state.tab;
    return TABS[tab]?.includes(this.actor?.type) ? tab : "moves";
  }

  async #update() {
    const isVisible = ["pokemon", "character"].includes(this.actor?.type) && this.actor.isOwner && game.user.settings.showTokenPanel;
    if (isVisible) return this.render({ force: true });
    if (this.rendered) await this.close({ animate: false });
    this.#reserveSpace();
  }

  /** @override */
  async _insertElement(element) {
    const existing = document.getElementById(element.id);
    if (existing) existing.replaceWith(element);
    else document.getElementById("interface").append(element);
  }

  /** @inheritDoc */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const { actor } = this;
    const trainer = trainerOf(actor);
    const targets = [...game.user.targets].map(token => token.actor).filter(Boolean);
    const tab = this.#activeTab;
    return Object.assign(context, {
      view: { ...actorView(actor), ap: actor.system.ap ?? null },
      theme: actor.type === "character" ? themeOf(actor).style : "",
      tabs: Object.entries(TABS)
        .filter(([, types]) => types.includes(actor.type))
        .map(([id]) => ({ id, label: game.i18n.localize(`BPTU.Panel.${id}`), isActive: id === tab })),
      [tab]: await this.#tabContext(tab, actor, targets),
      isMinimized: this.#state.minimized,
      isTurn: isActorTurn(actor),
      canRecall: actor.type === "pokemon" && !!tokenOnField(actor),
      evasions: evasionViews(actor),
      movement: movementViews(actor.system.capabilities).slice(0, 4),
      partners: trainer ? this.#partners(trainer, actor) : [],
      hasTrainer: !!trainer,
      target: targets.length === 1 ? targetView([...game.user.targets][0]) : null,
      targetCount: targets.length > 1 ? targets.length : 0
    });
  }

  /** @inheritDoc */
  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    this.element.addEventListener("change", event => this.#onChange(event));
    this.element.addEventListener("contextmenu", event => this.#onContextMenu(event));
    this.element.addEventListener("dragstart", event => this.#onDragStart(event));
    this.element.addEventListener("pointerdown", event => this.#onGrab(event));
    this.element.addEventListener("dblclick", event => event.target.closest(".bptu-panel__grip") && this.#resetPosition());
    this.element.addEventListener("pointerover", event => this.#describeAction(event));
    new ContextMenu.implementation(this.element, ".bptu-partner[data-actor-id]", partnerMenu(), { jQuery: false, fixed: true });
  }

  /** @inheritDoc */
  async _onRender(context, options) {
    await super._onRender(context, options);
    this.element.dataset.type = context.view.primary;
    this.element.dataset.typeB = context.view.secondary;
    this.element.classList.toggle("is-turn", context.isTurn);
    this.element.classList.toggle("is-minimized", context.isMinimized);
    this.#animateHealth(context.view);
    this.place();
  }

  /** Dados só da aba aberta. */
  async #tabContext(tab, actor, targets) {
    const attacks = [...(actor.attacks?.values() ?? [])].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
    const isManeuver = move => move.system.keywords?.includes("Maneuver");
    const shown = game.settings.get("ptu", "metagame.showTypeEffectiveness") ? targets : [];
    switch (tab) {
      case "moves":
        return {
          main: attacks.filter(move => !isManeuver(move) && !move.system.isStruggle && move.showInTokenPanel).map(move => moveView(move, { targets: shown })),
          basic: attacks.filter(move => move.system.isStruggle).map(move => moveView(move, { targets: shown }))
        };
      case "maneuvers":
        return attacks.filter(move => isManeuver(move) && move.showInTokenPanel).map(move => ({ ...moveView(move), icon: MANEUVER_ICONS[maneuverId(move)] ?? "fa-hand-fist" }));
      case "bag":
        return bagView(actor, targets);
      case "talents":
        return talentsView(actor);
      case "skills":
        return skillViews(actor);
      default:
        return { stats: statViews(actor).filter(stat => stat.hasStage), conditions: conditionChoices(actor) };
    }
  }

  #partners(trainer, actor) {
    return [trainer, ...partyOf(trainer)].map(member => {
      const isOnField = !!tokenOnField(member);
      const hint = isOnField ? "select" : member === trainer ? "sheet" : "sendOut";
      return { ...actorView(member), isTrainer: member === trainer, isActive: member.id === actor.id, isOnField, hint: game.i18n.localize(`BPTU.Panel.hint.${hint}`) };
    });
  }

  /** Move a barra de vida do valor antigo para o novo, mesmo com o painel redesenhado. */
  #animateHealth({ id, health }) {
    const previous = this.#shownHealth.get(id);
    this.#shownHealth.set(id, health.bar);
    if (previous === undefined || previous === health.bar) return;
    const fill = this.element.querySelector(".bptu-panel__who .bptu-hp__fill");
    fill?.animate([{ width: `${previous}%` }, { width: `${health.bar}%` }], { duration: 700, easing: "cubic-bezier(.22, 1, .36, 1)" });
  }

  /** Encosta o painel no canto, à esquerda da barra lateral, acima da barra de macros se faltar largura. */
  place() {
    const panel = this.element;
    if (!panel) return;
    const saved = setting("panelPosition");
    const isFree = Number.isFinite(saved.left);
    panel.classList.toggle("is-free", isFree);
    if (isFree) {
      panel.style.left = `${Math.clamp(saved.left, 0, innerWidth - panel.offsetWidth)}px`;
      panel.style.top = `${Math.clamp(saved.top, 0, innerHeight - panel.offsetHeight)}px`;
      panel.style.right = panel.style.bottom = "auto";
      return this.#reserveSpace();
    }
    const sidebar = document.getElementById("sidebar").getBoundingClientRect();
    const hotbar = document.getElementById("hotbar")?.getBoundingClientRect();
    const right = innerWidth - sidebar.left + (sidebar.width > 60 ? EDGE_GAP : EDGE_GAP + 2);
    const left = innerWidth - right - panel.offsetWidth;
    const overlapsHotbar = hotbar?.height && left < hotbar.right + HOTBAR_GAP;
    panel.style.left = panel.style.top = "auto";
    panel.style.right = `${right}px`;
    panel.style.bottom = `${overlapsHotbar ? innerHeight - hotbar.top + HOTBAR_GAP : EDGE_GAP}px`;
    this.#reserveSpace();
  }

  /** Sobe a caixa de mensagem e os avisos do chat que ficam sobre o mapa, para o painel não cobrir nenhum. */
  #reserveSpace() {
    const column = document.getElementById("ui-right-column-1");
    if (!column) return;
    const panel = this.rendered && !this.element.classList.contains("is-free") ? this.element.getBoundingClientRect() : null;
    column.style.setProperty("--bptu-reserved", panel ? `${Math.max(innerHeight - panel.top - CHAT_MARGIN, 0)}px` : "0px");
  }

  async #resetPosition() {
    await game.settings.set(MODULE_ID, "panelPosition", {});
    this.place();
  }

  /** Arrasta o painel pela alça e guarda o lugar neste navegador. */
  #onGrab(event) {
    const grip = event.target.closest(".bptu-panel__grip");
    if (!grip || event.button !== 0) return;
    const { left, top } = this.element.getBoundingClientRect();
    const start = { x: event.clientX - left, y: event.clientY - top };
    let position = null;
    const onMove = move => {
      position = { left: move.clientX - start.x, top: move.clientY - start.y };
      Object.assign(this.element.style, { left: `${position.left}px`, top: `${position.top}px`, right: "auto", bottom: "auto" });
      this.element.classList.add("is-free");
    };
    const onUp = async () => {
      removeEventListener("pointermove", onMove);
      if (!position) return;
      await game.settings.set(MODULE_ID, "panelPosition", position);
      this.place();
    };
    addEventListener("pointermove", onMove);
    addEventListener("pointerup", onUp, { once: true });
  }

  async #onChange(event) {
    const { name, value, dataset } = event.target;
    if (name !== "health") return;
    const { health } = this.actor.system;
    const next = readRelative(value, Number(health.value) || 0, Number(dataset.max));
    if (Number.isFinite(next)) await this.actor.update({ "system.health.value": next });
    this.refresh();
  }

  #onContextMenu(event) {
    const row = event.target.closest("[data-item-id]");
    if (!row) return;
    event.preventDefault();
    const item = findItem(this.actor, row.dataset.itemId);
    if (item?.id) item.sheet.render(true);
  }

  #onDragStart(event) {
    const actorId = event.target.closest("[data-actor-id]")?.dataset.actorId;
    const item = this.actor.items.get(event.target.closest("[data-item-id]")?.dataset.itemId);
    const document = actorId ? game.actors.get(actorId) : item;
    if (document) event.dataTransfer.setData("text/plain", JSON.stringify(document.toDragData()));
  }

  /** Monta o balão de um golpe ou item só quando o cursor chega nele. */
  async #describeAction(event) {
    const row = event.target.closest("[data-item-id]:not([data-described])");
    if (!row) return;
    row.dataset.described = "";
    const item = findItem(this.actor, row.dataset.itemId);
    const effect = item ? await enrichEffect(item) : "";
    if (!effect) return;
    const details = [translateText(item.system.range), ...(item.system.keywords ?? [])].filter(Boolean).join(" · ");
    const html = `<div class="bptu-tip"><strong>${foundry.utils.escapeHTML(moveName(item))}</strong><p>${foundry.utils.escapeHTML(details)}</p>${effect}</div>`;
    if (row.matches(":hover")) game.tooltip.activate(row, { html, direction: "UP" });
    row.dataset.tooltipHtml = html;
    row.dataset.tooltipDirection = "UP";
  }

  static async #setState(panel, changes) {
    await game.settings.set(MODULE_ID, "panelState", { ...setting("panelState"), ...changes });
    panel.refresh();
  }

  static #onShowTab(_event, target) {
    return BattlePanel.#setState(this, { tab: target.dataset.panelTab, minimized: false });
  }

  static #onMinimize() {
    return BattlePanel.#setState(this, { minimized: !this.#state.minimized });
  }

  static #onUse(event, target) {
    return findItem(this.actor, target.closest("[data-item-id]").dataset.itemId)?.use?.({ event });
  }

  static #onSkill(event, target) {
    return this.actor.attributes.skills[target.dataset.skill]?.roll({ event });
  }

  static #onSave(event) {
    return CONFIG.PTU.Actor.sheetClasses[this.actor.type].prototype._onSaveRoll.call({ actor: this.actor }, event);
  }

  static #onStage(_event, target) {
    const path = `system.stats.${target.dataset.stat}.stage.value`;
    const current = Number(foundry.utils.getProperty(this.actor._source, path)) || 0;
    return this.actor.update({ [path]: Math.clamp(current + Number(target.dataset.delta), -STAGE_LIMIT, STAGE_LIMIT) });
  }

  static async #onCondition(_event, target) {
    await toggleCondition(this.actor, target.dataset.slug);
    this.refresh();
  }

  static #onDex() {
    return game.ptu.macros.pokedex();
  }

  static #onEndTurn() {
    return game.combat?.nextTurn();
  }

  static #onOpenParty() {
    return game.modules.get(MODULE_ID).api.openPartyBox(this.actor);
  }

  static #onOpenSheet() {
    return this.actor.sheet.render(true);
  }

  static #onRecall() {
    return recall(this.actor);
  }

  /** Clicar num parceiro seleciona o token dele; se estiver na Pokébola, manda para o campo. */
  static async #onPartner(_event, target) {
    const member = game.actors.get(target.dataset.actorId);
    const token = tokenOnField(member);
    if (token) return focusToken(token);
    if (member.type === "pokemon") await sendOut(member);
    else member.sheet.render(true);
  }
}

const isActorTurn = actor => !!game.combat?.started && game.combat.combatant?.actor?.id === actor.id;

function partnerMenu() {
  const memberOf = element => game.actors.get(element.dataset.actorId);
  const isPokemon = element => memberOf(element)?.type === "pokemon";
  return [
    { label: "BPTU.Party.sheet", icon: "fa-solid fa-id-card", onClick: (_event, element) => memberOf(element).sheet.render(true) },
    { label: "BPTU.Party.sendOut", icon: "fa-solid fa-arrow-up-from-bracket", visible: element => isPokemon(element) && !tokenOnField(memberOf(element)), onClick: (_event, element) => sendOut(memberOf(element)) },
    { label: "BPTU.Party.recall", icon: "fa-solid fa-arrow-rotate-left", visible: element => isPokemon(element) && !!tokenOnField(memberOf(element)), onClick: (_event, element) => recall(memberOf(element)) }
  ];
}

const targetView = ({ actor, document }) => ({ ...actorView(actor), name: visibleName(actor, document), canSeeHealth: canSeeHealth(actor, document) });

function bagView(actor, targets) {
  const [target] = targets;
  // A chance entrega a dificuldade, que o PTR só mostra a quem pode ver a ficha do alvo.
  const canCapture = targets.length === 1 && target.type === "pokemon" && !target.hasPlayerOwner && !target.isPrivate;
  const balls = (actor.itemTypes.pokeball ?? []).map(item => ({ ...itemView(item), chance: canCapture ? captureChance(actor, item, target) : null }));
  const items = actor.itemTypes.item.filter(item => USABLE_POCKETS.includes(pocketId(item)) || item.showInTokenPanel).map(itemView);
  return { balls, items };
}

function talentsView(actor) {
  const pinned = type => (actor.itemTypes[type] ?? []).filter(item => item.showInTokenPanel);
  return [...(actor.itemTypes.ability ?? []), ...["feat", "edge", "pokeedge", "capability"].flatMap(pinned), ...orders(actor)].map(itemView);
}

/** Ordens de treinador aparecem sempre: são as ações dele em combate. */
const orders = actor => (actor.itemTypes.feat ?? []).filter(item => !item.showInTokenPanel && item.system.keywords?.includes("Orders"));

/**
 * Põe o painel no lugar do painel do PTR, que continua a receber as chamadas do sistema.
 * @returns {BattlePanel|null}
 */
export function registerBattlePanel() {
  if (!setting("battlePanel")) return null;
  const legacy = game.ptu.tokenPanel;
  const panel = new BattlePanel();
  game.ptu.tokenPanel = {
    refresh: panel.refresh,
    render: () => panel.refresh(),
    close: options => panel.close(options),
    getData: options => legacy.getData(options),
    get token() { return panel.token; },
    get actor() { return panel.actor; }
  };
  for (const hook of ["updateActor", "createItem", "updateItem", "deleteItem", "createToken", "deleteToken", "updateCombat", "deleteCombat", "canvasReady", "targetToken", "updateUser"]) Hooks.on(hook, () => panel.refresh());
  Hooks.on("collapseSidebar", () => setTimeout(() => panel.place(), 260));
  addEventListener("resize", foundry.utils.debounce(() => panel.place(), 100));
  return panel;
}
