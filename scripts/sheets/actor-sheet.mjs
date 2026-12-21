import { MODULE_ID } from "../constants.mjs";
import { toggleCondition } from "../conditions.mjs";
import { findItem } from "../view/items.mjs";
import { enrichEffect, originsHtml } from "../view/text.mjs";
import { dropItem } from "./drop-rules.mjs";
import { readField } from "./fields.mjs";

const { HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;

/** Base das duas fichas: edição campo a campo, itens, arrastar e soltar e ações comuns. */
export class BetterActorSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  /** @inheritDoc */
  static DEFAULT_OPTIONS = {
    classes: ["better-ptu", "bptu-sheet"],
    position: { width: 1000, height: 700 },
    window: {
      resizable: true,
      contentClasses: ["bptu-sheet__content"],
      controls: [
        { action: "openTraining", icon: "fa-solid fa-dumbbell", label: "BPTU.Action.training", ownership: "OWNER" },
        { action: "openNotes", icon: "fa-solid fa-book", label: "BPTU.Action.notes", ownership: "OWNER" },
        { action: "configureActor", icon: "fa-solid fa-palette", label: "BPTU.Action.configure", ownership: "OWNER" }
      ]
    },
    actions: {
      browse: BetterActorSheet.#onBrowse,
      changeQuantity: BetterActorSheet.#onChangeQuantity,
      chatItem: BetterActorSheet.#onChatItem,
      configureActor: BetterActorSheet.#onConfigureActor,
      createItem: BetterActorSheet.#onCreateItem,
      deleteItem: BetterActorSheet.#onDeleteItem,
      editItem: BetterActorSheet.#onEditItem,
      editPortrait: BetterActorSheet.#onEditPortrait,
      heal: BetterActorSheet.#onHeal,
      openActor: BetterActorSheet.#onOpenActor,
      openNotes: BetterActorSheet.#onOpenNotes,
      openParty: BetterActorSheet.#onOpenParty,
      openTraining: BetterActorSheet.#onOpenTraining,
      openUuid: BetterActorSheet.#onOpenUuid,
      removeCondition: BetterActorSheet.#onRemoveCondition,
      rollSave: BetterActorSheet.#onRollSave,
      rollSkill: BetterActorSheet.#onRollSkill,
      setPips: BetterActorSheet.#onSetPips,
      step: BetterActorSheet.#onStep,
      toggleCondition: BetterActorSheet.#onToggleCondition,
      toggleItem: BetterActorSheet.#onToggleItem,
      toggleItemEnabled: BetterActorSheet.#onToggleItemEnabled,
      useItem: { handler: BetterActorSheet.#onUseItem, buttons: [0] }
    }
  };

  /** Itens com a descrição aberta, para reabrir depois de cada atualização. */
  #openItems = new Set();

  /** Vida mostrada na última renderização, de onde a barra anima. */
  #shownHealth = null;

  /** @override */
  get title() {
    return this.actor.name;
  }

  /** Tema de Pokébola da ficha, lido por partes do PTR que ainda usam as fichas antigas. */
  get ballStyle() {
    return this.actor.flags?.ptu?.theme || "default";
  }

  /** A ficha original do PTR, de onde vêm ações que ele não expõe de outro jeito. */
  get _legacySheet() {
    return CONFIG.PTU.Actor.sheetClasses[this.actor.type].prototype;
  }

  /** @override */
  get isEditable() {
    return super.isEditable && (game.user.isGM || !this.actor.isUsageProhibited({ notify: false }));
  }

  /** @inheritDoc */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    return Object.assign(context, {
      actor: this.actor,
      system: this.actor.system,
      isGM: game.user.isGM,
      isOwner: this.actor.isOwner,
      injuryPips: Array.from({ length: 10 }, (_empty, i) => ({ value: i + 1, on: i < this.actor.system.health.injuries }))
    });
  }

  /** @inheritDoc */
  async _onRender(context, options) {
    await super._onRender(context, options);
    this.#describeOrigins();
    this.#animateHealth(context.view?.health);
    await Promise.all([...this.#openItems].map(key => this.#fillEffect(key)));
  }

  /** @inheritDoc */
  _attachFrameListeners() {
    super._attachFrameListeners();
    this.element.addEventListener("contextmenu", event => this.#onContextMenu(event));
  }

  /** @override */
  _onChangeForm(_formConfig, event) {
    if (!this.isEditable) return;
    const field = event.target;
    if (field.dataset.itemField) return this.#updateItemField(field);
    if (field.name) return this.#updateField(field);
  }

  /** @override */
  async _onDropItem(event, item) {
    return dropItem(this.actor, item, event, { sort: () => this._onSortItem(event, item) });
  }

  /** @inheritDoc */
  async _onDrop(event) {
    const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
    if (data.type === "pokedollar") return Object.getPrototypeOf(this._legacySheet)._onDrop.call({ actor: this.actor }, event);
    return super._onDrop(event);
  }

  /**
   * Recebe um item solto sobre o token, como a ficha antiga fazia.
   * @param {object} data
   */
  async emulateItemDrop(data) {
    const item = await Item.implementation.fromDropData(data);
    return dropItem(this.actor, item, null);
  }

  /** Grava só o campo alterado, para duas pessoas poderem editar a mesma ficha. */
  async #updateField(field) {
    const current = foundry.utils.getProperty(this.actor._source, field.name);
    const value = readField(field, { current, maximum: Number(field.dataset.max) });
    if (value === undefined || value === current) return this.render();
    await this.actor.update({ [field.name]: value });
  }

  /** Grava um campo de um item da ficha. */
  async #updateItemField(field) {
    const item = this.actor.items.get(field.closest("[data-item-id]")?.dataset.itemId);
    const current = foundry.utils.getProperty(item?._source ?? {}, field.dataset.itemField);
    const value = readField(field, { current });
    if (item && value !== undefined && value !== current) await item.update({ [field.dataset.itemField]: value });
    else this.render();
  }

  /** Põe em cada valor derivado o balão que explica de onde ele vem. */
  #describeOrigins() {
    for (const element of this.element.querySelectorAll("[data-origins]")) {
      const html = originsHtml(this.actor, element.dataset.origins);
      if (html) element.dataset.tooltipHtml = html;
    }
  }

  /** Move a barra de vida do valor antigo para o novo. */
  #animateHealth(health) {
    if (!health) return;
    const previous = this.#shownHealth;
    this.#shownHealth = health.bar;
    const fill = this.element.querySelector(".bptu-side .bptu-hp__fill");
    if (!fill || previous === null || previous === health.bar) return;
    fill.animate([{ width: `${previous}%` }, { width: `${health.bar}%` }], { duration: 700, easing: "cubic-bezier(.22, 1, .36, 1)" });
  }

  /** Escreve a descrição completa de um item aberto. */
  async #fillEffect(key) {
    const row = this.element.querySelector(`[data-item-id="${CSS.escape(key)}"]`);
    const item = findItem(this.actor, key);
    const target = row?.querySelector(":scope [data-effect]");
    if (!item || !target) return;
    row.classList.add("is-open");
    target.innerHTML = await enrichEffect(item);
  }

  /** Clique direito num item abre a ficha dele. */
  #onContextMenu(event) {
    const row = event.target.closest("[data-item-id]");
    if (!row || event.target.closest("input, textarea")) return;
    event.preventDefault();
    this.#openItemSheet(row.dataset.itemId);
  }

  async #openItemSheet(key) {
    const item = this.actor.items.get(key) ?? (await this._legacySheet._materializePhantomItem.call({ actor: this.actor }, key));
    item?.sheet.render(true);
  }

  static async #onBrowse(_event, target) {
    await game.ptu.compendiumBrowser.loadTab(target.dataset.tab);
  }

  static async #onChangeQuantity(event, target) {
    const item = this.actor.items.get(target.closest("[data-item-id]").dataset.itemId);
    const step = Number(target.dataset.delta) * (event.shiftKey ? 5 : 1);
    await item?.update({ "system.quantity": Math.max((Number(item.system.quantity) || 0) + step, 0) });
  }

  static #onChatItem(_event, target) {
    return findItem(this.actor, target.closest("[data-item-id]").dataset.itemId)?.sendToChat?.();
  }

  static #onConfigureActor() {
    this._legacySheet._onConfigureActor.call({ actor: this.actor });
  }

  static async #onCreateItem(_event, target) {
    const { type, category } = target.dataset;
    const name = game.i18n.format("BPTU.Item.newName", { type: game.i18n.localize(`TYPES.Item.${type}`) });
    const [item] = await this.actor.createEmbeddedDocuments("Item", [{ name, type, system: category ? { category } : {} }]);
    item?.sheet.render(true);
  }

  static async #onDeleteItem(event, target) {
    const item = this.actor.items.get(target.closest("[data-item-id]").dataset.itemId);
    if (!item) return;
    const isConfirmed = event.shiftKey || (await DialogV2.confirm({
      classes: ["better-ptu", "bptu-dialog"],
      window: { title: "BPTU.Item.deleteTitle", icon: "fa-solid fa-trash" },
      content: `<p>${game.i18n.format("BPTU.Item.deleteText", { name: foundry.utils.escapeHTML(item.name) })}</p>`
    }));
    if (isConfirmed) await item.delete();
  }

  static #onEditItem(_event, target) {
    return this.#openItemSheet(target.closest("[data-item-id]").dataset.itemId);
  }

  static async #onEditPortrait() {
    const { FilePicker } = foundry.applications.apps;
    const picker = new FilePicker.implementation({ current: this.actor.img, type: "image", callback: path => this.actor.update({ img: path }) });
    await picker.browse();
  }

  static #onHeal() {
    return game.modules.get(MODULE_ID).api.healActors([this.actor]);
  }

  static #onOpenActor(_event, target) {
    return game.actors.get(target.dataset.actorId)?.sheet.render(true);
  }

  static #onOpenNotes() {
    return Object.getPrototypeOf(this._legacySheet).openNotes.call({ actor: this.actor, openNotes: () => {} });
  }

  static #onOpenParty() {
    return game.modules.get(MODULE_ID).api.openPartyBox(this.actor);
  }

  static #onOpenTraining() {
    return new CONFIG.PTU.ui.pokemonTraining.sheetClass({ actor: this.actor }).render(true);
  }

  static async #onOpenUuid(_event, target) {
    return (await fromUuid(target.dataset.uuid))?.sheet.render(true);
  }

  static async #onRemoveCondition(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item) return;
    return event.shiftKey || !item.decrease ? item.delete() : item.decrease();
  }

  static #onRollSave(event) {
    return this._legacySheet._onSaveRoll.call({ actor: this.actor }, event);
  }

  static #onRollSkill(event, target) {
    return this.actor.attributes.skills[target.dataset.skill]?.roll({ event });
  }

  /** Clicar no último ponto aceso apaga ele; em outro, acende até ali. */
  static #onSetPips(_event, target) {
    const { path } = target.closest("[data-path]").dataset;
    const current = Number(foundry.utils.getProperty(this.actor._source, path)) || 0;
    const chosen = Number(target.dataset.value);
    return this.actor.update({ [path]: chosen === current ? chosen - 1 : chosen });
  }

  static #onStep(event, target) {
    const { path, delta, min = -Infinity, max = Infinity } = target.dataset;
    const current = Number(foundry.utils.getProperty(this.actor._source, path)) || 0;
    const step = Number(delta) * (event.shiftKey ? 5 : 1);
    return this.actor.update({ [path]: Math.clamp(current + step, Number(min), Number(max)) });
  }

  static #onToggleCondition(_event, target) {
    return toggleCondition(this.actor, target.dataset.slug);
  }

  static async #onToggleItem(_event, target) {
    const row = target.closest("[data-item-id]");
    const { itemId } = row.dataset;
    if (this.#openItems.delete(itemId)) return row.classList.remove("is-open");
    this.#openItems.add(itemId);
    await this.#fillEffect(itemId);
  }

  static #onToggleItemEnabled(_event, target) {
    return this.actor.items.get(target.closest("[data-item-id]").dataset.itemId)?.toggleEnableState?.();
  }

  static #onUseItem(event, target) {
    return findItem(this.actor, target.closest("[data-item-id]").dataset.itemId)?.use?.({ event });
  }
}
