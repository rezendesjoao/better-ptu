import { MODULE_ID, PARTY_SIZE, templatePath } from "../constants.mjs";
import { askGM } from "../gm-actions.mjs";
import { dropItem } from "../sheets/drop-rules.mjs";
import { actorView, natureView, radarView } from "../view/actor.mjs";
import { itemView, moveView } from "../view/items.mjs";
import { recall, sendOut, tokenOnField } from "./field.mjs";
import { healActors } from "./heal.mjs";
import { boxesOf, ensureFolders, looseOf, partyOf, placePokemon, trainerOf } from "./party.mjs";

const { ApplicationV2, DialogV2, HandlebarsApplicationMixin } = foundry.applications.api;
const { ContextMenu, DragDrop, TextEditor } = foundry.applications.ux;

/** Lugares de uma caixa; ela cresce uma fileira por vez quando enche. */
const BOX_SIZE = 30;
const BOX_COLUMNS = 6;
const OPEN_BOX_DELAY_MS = 700;
/** Cor das caixas que ainda não têm uma, igual à das pastas do Foundry. */
const DEFAULT_COLOR = "#816b66";
const WATCHED_HOOKS = ["createActor", "updateActor", "deleteActor", "createItem", "updateItem", "deleteItem", "createFolder", "updateFolder", "deleteFolder", "createToken", "deleteToken"];

/** Equipe e caixas de um treinador, como o PC dos jogos. */
export class PartyBox extends HandlebarsApplicationMixin(ApplicationV2) {
  /** @inheritDoc */
  static DEFAULT_OPTIONS = {
    id: "bptu-party-box",
    classes: ["better-ptu", "bptu-party-box"],
    position: { width: 1080, height: 690 },
    window: { icon: "fa-solid fa-computer-classic", resizable: true, contentClasses: ["bptu-pc"] },
    actions: {
      createBox: PartyBox.#onCreateBox,
      deleteBox: PartyBox.#onDeleteBox,
      field: PartyBox.#onField,
      healParty: PartyBox.#onHealParty,
      move: PartyBox.#onMove,
      openSheet: PartyBox.#onOpenSheet,
      openStarter: PartyBox.#onOpenStarter,
      release: PartyBox.#onRelease,
      select: PartyBox.#onSelect,
      showBox: PartyBox.#onShowBox
    }
  };

  /** @override */
  static PARTS = {
    party: { template: templatePath("party/party") },
    box: { template: templatePath("party/box"), scrollable: [".bptu-pc__grid"] },
    info: { template: templatePath("party/info"), scrollable: [""] }
  };

  #trainer;
  #boxIndex = 0;
  #selectedId = null;
  #hooks = [];
  #hoveredTab = null;
  #openTimer = 0;
  #refresh = foundry.utils.debounce(() => this.rendered && this.render(), 60);

  #dragDrop = new DragDrop.implementation({
    dragSelector: ".bptu-mon[data-actor-id]",
    dropSelector: "[data-area], .bptu-pc__box > nav",
    permissions: { dragstart: () => true, drop: () => true },
    callbacks: { dragstart: event => this.#onDragStart(event), dragover: event => this.#onDragOver(event), drop: event => this.#onDrop(event) }
  });

  constructor({ trainer, ...options }) {
    super(options);
    this.#trainer = trainer;
  }

  /** @override */
  get title() {
    return game.i18n.format("BPTU.Party.title", { name: this.#trainer.name });
  }

  /** Troca o treinador da janela aberta. */
  async showTrainer(trainer) {
    this.#trainer = trainer;
    this.#boxIndex = 0;
    this.#selectedId = null;
    await this.render({ window: { title: this.title } });
  }

  /** @inheritDoc */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const trainer = this.#trainer;
    const party = partyOf(trainer);
    const boxes = this.#boxes();
    this.#boxIndex = Math.clamp(this.#boxIndex, 0, boxes.length - 1);
    const selected = this.#findSelected(party, boxes);
    return Object.assign(context, {
      isEditable: trainer.isOwner,
      isGM: game.user.isGM,
      trainer: { id: trainer.id, name: trainer.name, img: trainer.img, level: trainer.system.level.current },
      trainers: this.#trainerChoices(),
      party: Array.from({ length: Math.max(PARTY_SIZE, party.length) }, (_empty, slot) => ({ slot, mon: party[slot] ? this.#monView(party[slot]) : null })),
      count: party.length,
      partySize: PARTY_SIZE,
      box: this.#boxView(boxes[this.#boxIndex]),
      canEditBox: trainer.isOwner && !!boxes[this.#boxIndex].folder,
      boxes: boxes.map((box, index) => ({ index, id: box.id, area: box.area, name: box.name, count: box.members.length, color: box.color, isCurrent: index === this.#boxIndex })),
      selected: selected ? this.#infoView(selected) : null
    });
  }

  /** @inheritDoc */
  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    this.#hooks = WATCHED_HOOKS.map(name => [name, Hooks.on(name, this.#refresh)]);
    this.element.addEventListener("dblclick", event => this.#onDoubleClick(event));
    this.element.addEventListener("change", event => this.#onChange(event));
    new ContextMenu.implementation(this.element, ".bptu-mon[data-actor-id]", this.#menuEntries(), { jQuery: false, fixed: true });
    if (this.#trainer.isOwner) await ensureFolders(this.#trainer);
  }

  /** @inheritDoc */
  async _onRender(context, options) {
    await super._onRender(context, options);
    this.#dragDrop.bind(this.element);
  }

  /** @inheritDoc */
  _onClose(options) {
    super._onClose(options);
    for (const [name, id] of this.#hooks) Hooks.off(name, id);
  }

  /** Caixas do treinador e, se houver, a dos Pokémon que ainda não são dele. */
  #boxes() {
    const boxes = boxesOf(this.#trainer).map(box => ({
      ...box,
      area: "box",
      name: isMainBox(box) ? game.i18n.localize("BPTU.Party.mainBox") : box.folder.name,
      color: box.folder?.color?.css ?? DEFAULT_COLOR
    }));
    const loose = looseOf(this.#trainer);
    if (loose.length) boxes.push({ id: "loose", area: "loose", members: loose, name: game.i18n.localize("BPTU.Party.loose"), color: DEFAULT_COLOR });
    return boxes;
  }

  #boxView(box) {
    const rows = Math.ceil(Math.max(BOX_SIZE, box.members.length + 1) / BOX_COLUMNS);
    return {
      ...box,
      isCustom: box.area === "box" && !isMainBox(box),
      cells: Array.from({ length: rows * BOX_COLUMNS }, (_empty, slot) => ({ slot, mon: box.members[slot] ? this.#monView(box.members[slot]) : null }))
    };
  }

  #monView(pokemon) {
    return { ...actorView(pokemon), isSelected: pokemon.id === this.#selectedId, isOnField: !!tokenOnField(pokemon), item: pokemon.itemTypes.item[0]?.img ?? null };
  }

  #findSelected(party, boxes) {
    const all = [...party, ...boxes.flatMap(box => box.members)];
    const selected = all.find(pokemon => pokemon.id === this.#selectedId) ?? party[0] ?? all[0] ?? null;
    this.#selectedId = selected?.id ?? null;
    return selected;
  }

  #infoView(pokemon) {
    const moves = [...pokemon.attacks.values()].filter(move => !move.system.isStruggle && !move.system.keywords?.includes("Maneuver"));
    return {
      ...this.#monView(pokemon),
      radar: radarView(pokemon),
      nature: natureView(pokemon),
      moves: moves.map(move => moveView(move)),
      abilities: pokemon.itemTypes.ability.map(itemView),
      heldItems: pokemon.itemTypes.item.map(itemView),
      isInParty: partyOf(this.#trainer).includes(pokemon),
      isLoose: trainerOf(pokemon) !== this.#trainer
    };
  }

  #trainerChoices() {
    const trainers = game.actors.filter(actor => actor.type === "character" && actor.isOwner);
    return trainers.length > 1 ? trainers.sort((a, b) => a.name.localeCompare(b.name)).map(({ id, name }) => ({ value: id, label: name })) : null;
  }

  #menuEntries() {
    const pokemonOf = element => game.actors.get(element.dataset.actorId);
    const isInParty = element => partyOf(this.#trainer).includes(pokemonOf(element));
    const isOnField = element => !!tokenOnField(pokemonOf(element));
    const canEdit = element => pokemonOf(element)?.isOwner;
    return [
      { label: "BPTU.Party.sheet", icon: "fa-solid fa-id-card", onClick: (_event, element) => pokemonOf(element).sheet.render(true) },
      { label: "BPTU.Party.sendOut", icon: "fa-solid fa-arrow-up-from-bracket", visible: element => canEdit(element) && !isOnField(element), onClick: (_event, element) => sendOut(pokemonOf(element)) },
      { label: "BPTU.Party.recall", icon: "fa-solid fa-arrow-rotate-left", visible: element => canEdit(element) && isOnField(element), onClick: (_event, element) => recall(pokemonOf(element)) },
      { label: "BPTU.Party.heal", icon: "fa-solid fa-heart-pulse", visible: canEdit, onClick: (_event, element) => healActors([pokemonOf(element)]) },
      { label: "BPTU.Party.toBox", icon: "fa-solid fa-box-archive", visible: element => canEdit(element) && isInParty(element), onClick: (_event, element) => this.#moveTo(pokemonOf(element), "box") },
      { label: "BPTU.Party.toParty", icon: "fa-solid fa-users", visible: element => canEdit(element) && !isInParty(element), onClick: (_event, element) => this.#moveTo(pokemonOf(element), "party") }
    ];
  }

  #moveTo(pokemon, area) {
    const box = this.#boxes()[this.#boxIndex];
    return placePokemon(pokemon, { trainer: this.#trainer, area, boxId: box.area === "box" ? box.id : undefined });
  }

  #onDragStart(event) {
    const actor = game.actors.get(event.currentTarget.dataset.actorId);
    event.dataTransfer.setData("text/plain", JSON.stringify(actor.toDragData()));
    event.currentTarget.classList.add("is-dragged");
  }

  /** Marca onde o Pokémon vai cair e abre a caixa quando ele para em cima da aba dela. */
  #onDragOver(event) {
    const target = event.target.closest("[data-slot]") ?? event.target.closest("[data-area]");
    for (const element of this.element.querySelectorAll(".is-target")) if (element !== target) element.classList.remove("is-target");
    target?.classList.add("is-target");
    this.#openBoxWhileDragging(event.target.closest("[data-action=showBox]:not(.active)"));
  }

  #openBoxWhileDragging(tab) {
    if (tab === this.#hoveredTab) return;
    clearTimeout(this.#openTimer);
    this.#hoveredTab = tab;
    if (tab) this.#openTimer = setTimeout(() => tab.click(), OPEN_BOX_DELAY_MS);
  }

  /** Um Pokémon solto muda de lugar; um item solto sobre um Pokémon passa para ele. */
  async #onDrop(event) {
    const data = TextEditor.implementation.getDragEventData(event);
    this.#openBoxWhileDragging(null);
    const { area, boxId } = event.target.closest("[data-area]")?.dataset ?? {};
    const slot = event.target.closest("[data-slot]")?.dataset.slot;
    if (data.type === "Item") {
      const receiver = game.actors.get(event.target.closest("[data-actor-id]")?.dataset.actorId);
      return receiver ? dropItem(receiver, await Item.implementation.fromDropData(data), null) : null;
    }
    if (data.type !== "Actor" || !area) return;
    const pokemon = await Actor.implementation.fromDropData(data);
    if (pokemon?.type !== "pokemon" || pokemon.pack) return void ui.notifications.warn("BPTU.Party.onlyPokemon", { localize: true });
    if (!pokemon.isOwner) return void ui.notifications.warn("BPTU.Party.notYours", { localize: true });
    this.#selectedId = pokemon.id;
    await placePokemon(pokemon, { trainer: this.#trainer, area, boxId, slot: slot === undefined ? undefined : Number(slot) });
    this.#refresh();
  }

  #onDoubleClick(event) {
    game.actors.get(event.target.closest(".bptu-mon")?.dataset.actorId)?.sheet.render(true);
  }

  async #onChange(event) {
    const { name, value } = event.target;
    if (name === "trainer") return this.showTrainer(game.actors.get(value));
    const { id: folderId } = this.#boxes()[this.#boxIndex];
    if (name === "boxColor") await askGM("editBox", { folderId, color: value });
    if (name === "boxName" && value.trim()) await askGM("editBox", { folderId, name: value.trim() });
  }

  static #onSelect(_event, target) {
    this.#selectedId = target.dataset.actorId;
    this.render({ parts: ["party", "box", "info"] });
  }

  static #onShowBox(_event, target) {
    this.#boxIndex = Number(target.dataset.index);
    this.render({ parts: ["box"] });
  }

  static #onHealParty() {
    return healActors([this.#trainer, ...partyOf(this.#trainer)]);
  }

  static async #onField(_event, target) {
    const pokemon = game.actors.get(target.dataset.actorId);
    await (tokenOnField(pokemon) ? recall(pokemon) : sendOut(pokemon));
  }

  static #onMove(_event, target) {
    return this.#moveTo(game.actors.get(target.dataset.actorId), target.dataset.to);
  }

  static #onOpenSheet(_event, target) {
    return game.actors.get(target.dataset.actorId)?.sheet.render(true);
  }

  static #onOpenStarter() {
    return game.modules.get(MODULE_ID).api.openWizard(this.#trainer, { step: "starter" });
  }

  static async #onRelease(_event, target) {
    const pokemon = game.actors.get(target.dataset.actorId);
    const isConfirmed = await DialogV2.confirm({
      classes: ["better-ptu", "bptu-dialog"],
      window: { title: "BPTU.Party.releaseTitle", icon: "fa-solid fa-dove" },
      content: `<p>${game.i18n.format("BPTU.Party.releaseText", { name: foundry.utils.escapeHTML(pokemon.name) })}</p>`
    });
    if (isConfirmed) await placePokemon(pokemon, { trainer: this.#trainer, area: "loose" });
  }

  static async #onCreateBox() {
    const name = game.i18n.format("BPTU.Party.boxName", { number: this.#boxes().filter(box => box.area === "box").length + 1 });
    if (!(await ensureFolders(this.#trainer))) return;
    await askGM("createBox", { trainerId: this.#trainer.id, name });
    this.#boxIndex = this.#boxes().findLastIndex(box => box.area === "box");
    this.render();
  }

  static async #onDeleteBox() {
    const box = this.#boxes()[this.#boxIndex];
    if (box.members.length) return void ui.notifications.warn("BPTU.Party.boxNotEmpty", { localize: true });
    await askGM("deleteBox", { folderId: box.id });
    this.#boxIndex = 0;
  }
}

/** A caixa que todo treinador tem, sem nome próprio. */
const isMainBox = box => !box.folder || box.folder.name === "Box";

/** Treinador que faz sentido abrir quando ninguém foi escolhido: o do token selecionado, o do jogador ou o primeiro. */
function defaultTrainer() {
  return trainerOf(canvas.tokens?.controlled[0]?.actor) ?? game.user.character ?? game.actors.find(actor => actor.type === "character" && actor.isOwner);
}

/**
 * Abre a Party Box de um treinador ou do treinador de um Pokémon.
 * @param {Actor} [actor]
 */
export async function openPartyBox(actor) {
  const trainer = actor ? trainerOf(actor) : defaultTrainer();
  if (!trainer) return void ui.notifications.warn("BPTU.Party.noTrainer", { localize: true });
  const open = foundry.applications.instances.get("bptu-party-box");
  if (open) {
    await open.showTrainer(trainer);
    return open.bringToFront();
  }
  return new PartyBox({ trainer }).render({ force: true });
}
