/** Controle de data de qualquer design system pelo nome (`ion-datetime`, `ds-calendar`, `x-date-picker`). */
export const DATE_CONTROL_TAG = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*-(?:calendar|datetime|date-?picker)$/;

/** Tipos de `<input>` nativo cujo valor é uma data. */
export const DATE_INPUT_TYPE = /^(?:date|datetime-local|month|week)$/;

/** Data de pessoa (nascimento) é dado pessoal: nunca vai para o Analytics. */
export const PERSONAL_DATE = /nascimento|aniversario|birth/;

/** Placeholder da planilha para a data escolhida pela pessoa. */
export const DATE_OPTION_PLACEHOLDER = '[data-selecionada]';

/** Data escolhida exatamente como o controle emitiu (`15/12/2026`, ISO); `null` quando o valor não é uma data. */
export function chosenDate(value: unknown): string | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return /^\d{4}-\d{2}(?:-\d{2})?(?:[T ][\d:.]+(?:Z|[+-]\d{2}:?\d{2})?)?$|^\d{4}-W\d{2}$|^\d{2}\/\d{2}\/\d{4}$/.test(text) ? text : null;
}
