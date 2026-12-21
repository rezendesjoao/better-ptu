import { MODULE_ID } from "../constants.mjs";
import { BetterPokemonSheet } from "./pokemon-sheet.mjs";
import { BetterTrainerSheet } from "./trainer-sheet.mjs";

/** Registra as fichas do módulo como padrão; as do PTR continuam disponíveis em Configurar ficha. */
export function registerSheets() {
  const { DocumentSheetConfig } = foundry.applications.apps;
  DocumentSheetConfig.registerSheet(Actor, MODULE_ID, BetterPokemonSheet, { types: ["pokemon"], makeDefault: true, label: "BPTU.Sheet.pokemon" });
  DocumentSheetConfig.registerSheet(Actor, MODULE_ID, BetterTrainerSheet, { types: ["character"], makeDefault: true, label: "BPTU.Sheet.trainer" });
}
