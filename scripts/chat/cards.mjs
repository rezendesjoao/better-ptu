import { MODULE_ID, SKILL_ICONS } from "../constants.mjs";
import { giveBack } from "../fixes/consumables.mjs";
import { setting } from "../settings.mjs";
import { renderPartial } from "../templates.mjs";
import { healthTier } from "../view/actor.mjs";
import { contextOf, effectOf, expectedDamage, itemOf, matchupOf, moveOf, rollView, tagsOf, targetViews, usedItemView, uuidOf } from "./views.mjs";

const HP_PATH = "system.health.value";
const HITS = ["hit", "crit-hit", "blocked-crit"];
const DAMAGE_MODES = ["half", "weak", "resist", "flat"];
/** Mensagens antigas não repetem a animação da barra de vida ao abrir o chat. */
const FRESH_MS = 6000;
const HEALTH_IN_TEXT = /(-?\d+)\/(\d+) HP/;

/** Quem desenha cada tipo de mensagem do PTR. */
const BUILDERS = {
  "attack-roll": attackCard,
  "damage-roll": damageCard,
  "capture-throw": throwCard,
  "capture-calculation": captureCard,
  "skill-check": checkCard,
  initiative: initiativeCard,
  usage: usageCard
};

/** Liga os cartões do chat. O PTR monta a mensagem primeiro; o módulo só reorganiza o que ela já mostra. */
export function registerChatCards() {
  if (!setting("chatCards")) return;
  Hooks.on("preCreateChatMessage", rememberHealth);
  Hooks.on("renderChatMessageHTML", decorate);
}

function decorate(message, html) {
  html.classList.add("bptu-scope", "bptu-message");
  addPortrait(html, message.speakerActor);
  if (!message.isContentVisible || message.flags?.[MODULE_ID]?.card) return html.classList.toggle("has-card", !!message.flags?.[MODULE_ID]?.card);
  const build = builderOf(message, html);
  if (!build) return html.classList.toggle("is-plain", !html.querySelector(".message-content :is([class], [style])") && !html.querySelector(".flavor-text > *"));
  try {
    const card = build(message, html);
    if (!card) return;
    html.querySelector(".message-content").append(card);
    html.classList.add("has-card");
  } catch (error) {
    // Sem cartão, a mensagem original do PTR continua à vista.
    console.error(`${MODULE_ID} |`, error);
  }
}

function builderOf(message, html) {
  const build = BUILDERS[contextOf(message).type];
  if (build) return build;
  if (html.querySelector(".damage-taken")) return resultCard;
  if (message.flags?.ptu?.lowHpReminder) return reminderCard;
  return message.flags?.ptu?.origin?.item && html.querySelector(".item-to-chat") ? usageCard : null;
}

function addPortrait(html, actor) {
  const sender = html.querySelector(".message-sender");
  if (!sender) return;
  html.querySelector(".bptu-speaker")?.remove();
  if (!actor) return;
  const image = Object.assign(document.createElement("img"), { src: actor.img, alt: "", className: "bptu-speaker" });
  image.classList.toggle("is-pokemon", actor.type === "pokemon");
  sender.before(image);
}

/** Leva para o cartão os botões da mensagem original, com o que o PTR ligou neles. */
function adoptButtons(html, card, selector = ".message-buttons .button, .buttons .button, button.use") {
  const actions = card.querySelector(".bptu-card__actions");
  const buttons = html.querySelectorAll(selector);
  for (const button of buttons) {
    button.classList.add("bptu-button");
    actions.append(button);
  }
  actions.hidden = !buttons.length;
  return card;
}

const label = (key, data) => (data ? game.i18n.format(`BPTU.Chat.${key}`, data) : game.i18n.localize(`BPTU.Chat.${key}`));
const outcomeLabel = outcome => (outcome ? label(`outcome.${outcome}`) : null);
const kindOf = (key, move) => [label(key), move.category?.label].filter(Boolean).join(" · ");

function attackCard(message, html) {
  const move = moveOf(message, html);
  const card = renderPartial("card-attack", {
    move,
    kind: kindOf("attack", move),
    roll: rollView(message.rolls[0], message.flags.ptu.modifiers),
    targets: targetViews(message).map(target => ({ ...target, outcome: target.isPrivate ? null : target.outcome, outcomeLabel: target.isPrivate ? null : outcomeLabel(target.outcome) })),
    difficultyLabel: label("evasion"),
    effect: effectOf(move),
    tags: tagsOf(move)
  });
  return adoptButtons(html, card);
}

function damageCard(message, html) {
  const move = moveOf(message, html);
  const [normal, critical] = message.rolls;
  const { modifiers } = message.flags.ptu;
  const targets = targetViews(message).map((target, _index, all) => damageTargetView(message, move, target, all.length > 1));
  const canApply = targets.some(target => target.canApply);
  const card = renderPartial("card-damage", {
    move,
    kind: kindOf("damage", move),
    roll: rollView(normal, modifiers),
    critical: critical && targets.some(target => target.isCritical) ? rollView(critical, modifiers) : null,
    targets,
    canApply,
    isWaiting: targets.length > 0 && !canApply,
    applyLabel: label(targets.length > 1 ? "applyAll" : "apply"),
    modes: DAMAGE_MODES.map(mode => ({ mode, label: label(`mode.${mode}`), hint: label(`modeHint.${mode}`) }))
  });
  if (!targets.length) return adoptButtons(html, card);
  card.addEventListener("click", event => onDamageClick(event, message, html));
  return card;
}

function damageTargetView(message, move, target, isOneOfMany) {
  const isHit = HITS.includes(target.outcome);
  const amount = isHit ? expectedDamage(message, target) : null;
  return {
    ...target,
    isHit,
    isCritical: target.outcome === "crit-hit",
    matchup: matchupOf(target, move),
    expected: amount === null ? null : label("expected", { amount }),
    canApply: target.actor.isOwner,
    isApplicable: isOneOfMany && isHit && target.actor.isOwner,
    canEdit: message.canUserModify(game.user, "update"),
    choices: ["miss", "hit", "crit-hit"].map(outcome => ({ outcome, label: outcomeLabel(outcome), isCurrent: outcome === target.outcome || (outcome === "hit" && target.outcome === "blocked-crit") }))
  };
}

/** Os botões do cartão acionam os do PTR, que ficam escondidos na mesma mensagem. */
function onDamageClick(event, message, html) {
  const button = event.target.closest("button");
  if (!button) return;
  event.preventDefault();
  event.stopPropagation();
  const { mode, outcome, tokenId, uuid } = button.dataset;
  if (outcome) return message.update({ [`flags.ptu.context.outcomes.${tokenId}`]: outcome });
  // O PTR guarda os alvos da primeira vez que desenha a mensagem e não vê a troca de erro para acerto.
  message.targetsData = message.targets;
  const source = uuid ? `.mon-list-item[data-uuid="${uuid}"] .applicators [data-mode="${mode}"]` : `.damage-content .message-buttons [data-mode="${mode}"]`;
  html.querySelector(source)?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, shiftKey: event.shiftKey }));
}

/** O PTR não guarda na mensagem a vida que o alvo tinha; sem isso a barra mudaria a cada novo dano. */
function rememberHealth(message) {
  const applied = message.flags?.ptu?.appliedDamage;
  const actor = applied ? uuidOf(applied.uuid) : null;
  if (!actor) return;
  const lost = Number(applied.updates.find(update => update.path === HP_PATH)?.value) || 0;
  const { value, max } = actor.system.health;
  message.updateSource({ [`flags.${MODULE_ID}.health`]: { value, max, before: Number(value) + lost } });
}

function resultCard(message, html) {
  const applied = message.flags?.ptu?.appliedDamage;
  const actor = uuidOf(applied?.uuid) ?? message.speakerActor;
  if (!actor) return null;
  const { health, isUndone } = { health: message.getFlag(MODULE_ID, "health"), isUndone: !!applied?.isReverted };
  const amount = Number(applied?.updates.find(update => update.path === HP_PATH)?.value) || 0;
  html.querySelector(".message-sender").textContent = actor.name;
  addPortrait(html, actor);
  const card = renderPartial("card-result", {
    kind: isUndone ? "undone" : amount < 0 ? "heal" : amount > 0 ? "damage" : "none",
    amount: amount ? `${amount > 0 ? "−" : "+"}${Math.abs(amount)}` : null,
    text: label(amount < 0 ? "healed" : amount > 0 ? "hurt" : "unhurt"),
    health: health ? barView(health) : null,
    isDown: !!health && health.value <= 0
  });
  card.querySelector(".bptu-result__notes").append(...extraStatements(html));
  const tools = card.querySelector(".bptu-result__tools");
  for (const tool of html.querySelectorAll(".damage-taken > .iwr, .damage-taken .buttons .button")) tools.append(tool);
  if (health && Date.now() - message.timestamp < FRESH_MS) animateBar(card, health);
  return card;
}

const percentOf = (value, max) => Math.clamp((value / Math.max(max, 1)) * 100, 0, 100);
const barView = ({ value, max }) => ({ value, max, bar: percentOf(value, max), tier: healthTier(percentOf(value, max)) });

function animateBar(card, { before, value, max }) {
  const fill = card.querySelector(".bptu-hp__fill");
  fill?.animate([{ width: `${percentOf(before, max)}%` }, { width: `${percentOf(value, max)}%` }], { duration: 900, delay: 150, fill: "backwards", easing: "cubic-bezier(.22, 1, .36, 1)" });
}

/** As frases do PTR além da primeira, que só repete o número: ferimentos, HP temporário e barras de chefe. */
function extraStatements(html) {
  const lines = (html.querySelector(".damage-taken > .statements")?.innerHTML ?? "").split(/<br\s*\/?>/i).slice(1);
  return lines.map(line => {
    const item = document.createElement("li");
    item.innerHTML = line;
    return item;
  });
}

function usageCard(message, html) {
  const item = usedItemView(message, html);
  const card = renderPartial("card-usage", {
    item,
    icon: item.isMove ? item.type.icon : item.img,
    kind: item.isMove ? kindOf("move", item) : label(`kind.${item.type ?? "item"}`),
    effect: effectOf(item),
    tags: tagsOf(item),
    remaining: remainingView(message)
  });
  card.querySelector("[data-give-back]")?.addEventListener("click", () => giveBack(message));
  return adoptButtons(html, card);
}

/** Quantos sobraram na mochila quando o item é gasto ao usar. */
function remainingView(message) {
  const spent = message.getFlag(MODULE_ID, "spent");
  if (!spent) return null;
  const canReturn = !spent.isReturned && !!itemOf(message)?.isOwner && message.canUserModify(game.user, "update");
  return { text: spent.isReturned ? label("returned") : label("remaining", { count: spent.left }), canReturn };
}

function throwCard(message, html) {
  const ball = itemOf(message);
  return renderPartial("card-throw", {
    name: ball?.name ?? html.querySelector(".header-bar .action")?.textContent,
    img: ball?.img,
    kind: label("throw"),
    roll: rollView(message.rolls[0], message.flags.ptu.modifiers),
    targets: targetViews(message).map(target => ({ ...target, outcomeLabel: target.isPrivate ? null : outcomeLabel(target.outcome) })),
    difficultyLabel: label("evasion")
  });
}

/** Todos veem se a Pokébola segurou. A dificuldade, na barra de 1 a 100, só aparece para quem pode ver a ficha do alvo. */
function captureCard(message, html) {
  const ball = itemOf(message);
  const [target] = targetViews(message);
  if (!target) return null;
  const roll = rollView(message.rolls[0], message.flags.ptu.modifiers);
  const isCaptured = HITS.includes(target.outcome);
  const card = renderPartial("card-capture", {
    ball: { name: ball?.name, img: ball?.img },
    target,
    roll,
    isKnown: !target.isPrivate,
    isCaptured,
    title: label(isCaptured ? "captured" : "escaped", { name: target.name }),
    numbers: label(target.isPrivate ? "captureRoll" : "captureNumbers", { roll: roll.total, limit: target.difficulty }),
    limit: Math.clamp(Number(target.difficulty) || 0, 0, 100),
    marker: Math.clamp(roll.total, 0, 100)
  });
  adoptButtons(html, card);
  // O PTR escreve este botão só em inglês.
  for (const button of card.querySelectorAll(".apply-capture")) button.textContent = label("applyCapture");
  return card;
}

function checkCard(message, html) {
  const { skill } = contextOf(message);
  const title = skill ? game.i18n.localize(`PTU.Skills.${skill}`) : message.flags.ptu.title ?? contextOf(message).title;
  const targets = targetViews(message).filter(target => target.difficulty !== null);
  const card = renderPartial("card-check", {
    title,
    kind: label(skill ? "skill" : "save"),
    faIcon: SKILL_ICONS[skill] ?? "fa-shield-halved",
    roll: rollView(message.rolls[0], message.flags.ptu.modifiers),
    targets: targets.map(target => ({ ...target, outcomeLabel: target.isPrivate ? null : outcomeLabel(target.outcome) }))
  });
  return adoptButtons(html, card);
}

/** Aviso de pouca vida, com os itens que curam num clique. */
function reminderCard(message, html) {
  const [, value, max] = HEALTH_IN_TEXT.exec(html.querySelector(".message-content").textContent) ?? [];
  if (!max) return null;
  const items = html.querySelectorAll(".ptu-use-healing-item");
  const card = renderPartial("card-reminder", { title: label("lowHealth", { name: message.speaker.alias }), health: barView({ value: Number(value), max: Number(max) }), hasItems: items.length > 0 });
  return adoptButtons(html, card, ".ptu-use-healing-item");
}

function initiativeCard(message) {
  return renderPartial("card-initiative", { roll: rollView(message.rolls[0], message.flags.ptu.modifiers), kind: label("initiative") });
}
