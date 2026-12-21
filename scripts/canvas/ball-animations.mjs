import { MODULE_ID } from "../constants.mjs";
import { tokenOnField } from "../party/field.mjs";
import { trainerOf } from "../party/party.mjs";
import { setting } from "../settings.mjs";
import { ballImage } from "../view/actor.mjs";

const THROW_MS = 460;
const OPEN_MS = 320;
const RECALL_MS = 420;
const WOBBLE_MS = 460;
const REST_MS = 700;
const DRAW_CHECK_MS = 30;
const DRAW_ATTEMPTS = 40;
const BALL_SIZE = 0.42;
const WOBBLES_WHEN_CAUGHT = 3;
const RECALL_COLOR = 0xff5a4a;
const CAUGHT_COLOR = 0xffd65a;
const CAPTURED = ["hit", "crit-hit"];

/** Mostra a Pokébola no mapa ao mandar para o campo, recolher e tentar capturar. */
export function registerBallAnimations() {
  Hooks.on("createToken", (document, options) => play(document.parent, () => sendOut(document, options[MODULE_ID]?.sendOut), !!options[MODULE_ID]?.sendOut));
  Hooks.on("deleteToken", (document, options) => play(document.parent, () => recall(document), !!options[MODULE_ID]?.recall));
  Hooks.on("createChatMessage", message => play(canvas.scene, () => capture(message), message.flags?.ptu?.context?.type === "capture-calculation" && message.isContentVisible));
}

/** Uma animação é só enfeite: se ela falhar, o jogo segue. */
async function play(scene, animation, isWanted) {
  const isCalm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!isWanted || !canvas.ready || scene !== canvas.scene || isCalm || !setting("fieldAnimations")) return;
  try {
    await animation();
  } catch (error) {
    console.warn(`${MODULE_ID} |`, error);
  }
}

async function sendOut(document, { ball, from }) {
  const token = document.object;
  if (!token) return;
  const target = token.center;
  hold(token, true);
  try {
    await drawn(token);
    if (!token.isVisible) return;
    const sprite = await addSprite(ball, from ?? above(target), canvas.grid.size * BALL_SIZE);
    await fly(sprite, target);
    await Promise.all([flash(target), grow(document, target), fade(sprite)]);
  } finally {
    hold(token, false);
  }
}

async function recall(document) {
  const trainer = document.actor ? trainerOf(document.actor) : null;
  const source = trainer ? tokenOnField(trainer)?.object : null;
  if (document.hidden && !game.user.isGM) return;
  const start = centerOf(document);
  await shrink(document, start, source?.center ?? above(start));
}

async function capture(message) {
  const { targets, token: throwerId } = message.flags.ptu.context;
  const token = fromUuidSync(targets?.[0]?.token ?? "")?.object;
  if (!token?.isVisible) return;
  const isCaught = CAPTURED.includes(targets[0].outcome);
  const target = token.center;
  const thrower = canvas.scene.tokens.get(throwerId)?.object;
  const ball = fromUuidSync(message.flags.ptu.origin?.uuid ?? "");
  const sprite = await addSprite(ball?.img ?? ballImage(), thrower?.center ?? above(target), canvas.grid.size * BALL_SIZE);
  await fly(sprite, target);
  hold(token, true);
  try {
    await Promise.all([flash(target), shrink(token.document, target, target)]);
    for (let turn = 0; turn < (isCaught ? WOBBLES_WHEN_CAUGHT : 1 + (message.rolls[0].total % 2)); turn++) await wobble(sprite);
    await Promise.all([flash(target, isCaught ? CAUGHT_COLOR : 0xffffff), isCaught ? wait(REST_MS) : fade(sprite)]);
  } finally {
    hold(token, false);
    if (!sprite.destroyed) await fade(sprite);
  }
}

/** Um token novo leva alguns quadros para ser desenhado, e até lá o Foundry não sabe se ele está à vista. */
async function drawn(token) {
  for (let attempt = 0; !token.mesh && attempt < DRAW_ATTEMPTS; attempt++) await wait(DRAW_CHECK_MS);
}

const above = ({ x, y }) => ({ x, y: y - canvas.grid.size * 2 });
const wait = duration => new Promise(resolve => setTimeout(resolve, duration));
const sizeOf = document => Math.max(document.width, document.height) * canvas.grid.size;
const centerOf = document => ({ x: document.x + (document.width * canvas.grid.size) / 2, y: document.y + (document.height * canvas.grid.size) / 2 });

/** Esconde o token enquanto a Pokébola está fechada, sem mexer no documento. */
function hold(token, isHeld) {
  if (token.destroyed) return;
  token.renderable = !isHeld;
  token.renderFlags.set({ refreshVisibility: true });
}

async function addSprite(src, { x, y }, size) {
  const texture = await foundry.canvas.loadTexture(src);
  const sprite = new PIXI.Sprite(texture);
  sprite.anchor.set(0.5);
  sprite.position.set(x, y);
  sprite.scale.set(size / Math.max(texture.width, texture.height));
  return canvas.interface.addChild(sprite);
}

/** Roda uma função com o progresso de 0 a 1 a cada quadro. */
function tween(duration, onTick, easing = "easeInOutCosine") {
  const state = { progress: 0 };
  return foundry.canvas.animation.CanvasAnimation.animate([{ parent: state, attribute: "progress", from: 0, to: 1 }], { duration, easing, ontick: () => onTick(state.progress) });
}

function fly(sprite, target) {
  const start = { x: sprite.x, y: sprite.y };
  const height = canvas.grid.size * 1.2;
  return tween(THROW_MS, progress => {
    sprite.x = start.x + (target.x - start.x) * progress;
    sprite.y = start.y + (target.y - start.y) * progress - Math.sin(progress * Math.PI) * height;
    sprite.rotation = progress * Math.PI * 4;
  });
}

async function fade(sprite) {
  await tween(OPEN_MS, progress => (sprite.alpha = 1 - progress));
  sprite.destroy();
}

function wobble(sprite) {
  return tween(WOBBLE_MS, progress => (sprite.rotation = Math.sin(progress * Math.PI * 2) * 0.45));
}

/** Clarão da Pokébola abrindo, que respeita o modo para pessoas fotossensíveis. */
async function flash({ x, y }, color = 0xffffff) {
  if (canvas.photosensitiveMode) return;
  const circle = canvas.interface.addChild(new PIXI.Graphics());
  circle.beginFill(color).drawCircle(0, 0, canvas.grid.size * 0.7).endFill();
  circle.position.set(x, y);
  await tween(OPEN_MS, progress => {
    circle.scale.set(0.2 + progress);
    circle.alpha = 0.85 * (1 - progress);
  }, "easeOutCircle");
  circle.destroy();
}

async function grow(document, target) {
  const sprite = await addSprite(document.texture.src, target, sizeOf(document));
  const { x: full } = sprite.scale;
  await tween(OPEN_MS, progress => sprite.scale.set(full * (0.15 + 0.85 * progress)), "easeOutCircle");
  sprite.destroy();
}

async function shrink(document, start, end) {
  const sprite = await addSprite(document.texture.src, start, sizeOf(document));
  const { x: full } = sprite.scale;
  sprite.tint = RECALL_COLOR;
  await tween(RECALL_MS, progress => {
    sprite.position.set(start.x + (end.x - start.x) * progress, start.y + (end.y - start.y) * progress);
    sprite.scale.set(full * (1 - 0.9 * progress));
    sprite.alpha = 1 - 0.5 * progress;
  });
  sprite.destroy();
}
