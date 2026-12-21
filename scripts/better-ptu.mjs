import { registerBallAnimations } from "./canvas/ball-animations.mjs";
import { registerAfterCapture } from "./capture/after-capture.mjs";
import { registerChatCards } from "./chat/cards.mjs";
import { registerCombatTracker } from "./combat/tracker.mjs";
import { MODULE_ID } from "./constants.mjs";
import { registerConsumables } from "./fixes/consumables.mjs";
import { registerDuplicateGuard } from "./fixes/duplicates.mjs";
import { preparePokedex } from "./fixes/pokedex.mjs";
import { registerGMActions } from "./gm-actions.mjs";
import { registerKeybindings, registerShortcuts } from "./interface/shortcuts.mjs";
import { registerWindowTheme } from "./interface/windows.mjs";
import { registerBattlePanel } from "./panel/battle-panel.mjs";
import { healActors } from "./party/heal.mjs";
import { openPartyBox } from "./party/party-box.mjs";
import { registerSettings } from "./settings.mjs";
import { registerSheets } from "./sheets/register.mjs";
import { registerTemplates } from "./templates.mjs";
import { openStarterPicker } from "./trainer/starter-picker.mjs";

Hooks.once("init", () => {
  registerSettings();
  registerKeybindings();
  registerGMActions();
  registerTemplates();
  registerSheets();
  game.modules.get(MODULE_ID).api = { healActors, openPartyBox, openStarterPicker };
});

// O PTR liga os ganchos dele no init; os do módulo vêm depois, para trabalhar sobre o que ele já montou.
Hooks.once("setup", () => {
  registerBattlePanel();
  registerChatCards();
  registerConsumables();
  registerDuplicateGuard();
  registerCombatTracker();
  registerWindowTheme();
  registerShortcuts();
  registerBallAnimations();
  registerAfterCapture();
});

Hooks.once("ready", preparePokedex);
