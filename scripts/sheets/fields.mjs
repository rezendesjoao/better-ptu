const RELATIVE_NUMBER = /^([+\-=])\s*(-?\d+)$/;

/**
 * Lê o valor de um campo da ficha. Campos com `data-delta` aceitam contas: -7 tira, +20 soma, =30 define.
 * @param {HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement} field
 * @param {{current?: *, maximum?: number}} [options]
 * @returns {*} O novo valor, ou undefined quando o texto não serve
 */
export function readField(field, { current, maximum = NaN } = {}) {
  if (field.type === "checkbox") return field.checked;
  if ("delta" in field.dataset) return readRelative(field.value, Number(current) || 0, maximum);
  if (field.type !== "number" && field.dataset.dtype !== "Number") return field.value;
  if (field.value.trim() === "") return "nullable" in field.dataset ? null : 0;
  const number = Number(field.value);
  return Number.isNaN(number) ? undefined : number;
}

/** Aplica uma conta curta ao valor atual, sem passar do máximo ao somar. */
export function readRelative(text, current, maximum = NaN) {
  const typed = text.trim();
  if (typed === "") return null;
  const [, sign, amount] = RELATIVE_NUMBER.exec(typed) ?? [];
  if (!sign) {
    const number = Number(typed);
    return Number.isNaN(number) ? undefined : number;
  }
  if (sign === "=") return Number(amount);
  if (sign === "-") return current - Number(amount);
  const sum = current + Number(amount);
  return Number.isNaN(maximum) ? sum : Math.min(sum, Math.max(maximum, current));
}
