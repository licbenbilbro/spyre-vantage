/**
 * Returns calculator maths (OP-12). Pure functions, unit-tested in tests/unit/calc.test.ts.
 * All money in US$. Multiples are gross of fees unless mode is "carry".
 */
export interface CalcConfig {
  mode: 'gross' | 'carry';
  entryUsd: number;
  sliderMinUsd: number;
  sliderMaxUsd: number;
  carry?: number | undefined;
}

export const SLIDER_STEPS = 1000;

type Range = Pick<CalcConfig, 'sliderMinUsd' | 'sliderMaxUsd'>;

/** Log-scale slider: position 0..1000 <-> exit value. */
export const sliderToValue = (p: number, c: Range) => c.sliderMinUsd * Math.pow(c.sliderMaxUsd / c.sliderMinUsd, p / SLIDER_STEPS);
export const valueToSlider = (v: number, c: Range) =>
  Math.round((SLIDER_STEPS * Math.log(v / c.sliderMinUsd)) / Math.log(c.sliderMaxUsd / c.sliderMinUsd));

export interface CalcResult {
  raw: number; // exit ÷ entry
  gross: number; // after dilution
  multiple: number; // shown multiple (after carry in carry mode)
  investment: number;
  value: number; // investment × multiple
}

export function compute(c: CalcConfig, exitUsd: number, dilution: number, investment: number): CalcResult {
  const raw = exitUsd / c.entryUsd;
  const gross = raw * (1 - dilution);
  const multiple = c.mode === 'carry' && gross > 1 ? 1 + (gross - 1) * (1 - (c.carry ?? 0)) : gross;
  return { raw, gross, multiple, investment, value: investment * multiple };
}

/** "$2B", "$1.5B", "$0.75B", "$20B" (as the prototype). */
export function fmtBillions(usd: number): string {
  const v = usd / 1e9;
  return v >= 10 ? `$${v.toFixed(0)}B` : `$${v.toFixed(v < 1 ? 2 : 1).replace(/\.0$/, '')}B`;
}

/** "$500K", "$5M", "$12.5M", "$141M", "$2B". */
export function fmtMoney(usd: number): string {
  if (usd >= 1e9) return fmtBillions(usd);
  if (usd >= 1e6) return `$${(usd / 1e6).toFixed(usd >= 1e8 ? 0 : 1).replace(/\.0$/, '')}M`;
  return `$${Math.round(usd / 1e3)}K`;
}

export const fmtMultiple = (m: number, mode: CalcConfig['mode']) =>
  mode === 'carry' ? `${m.toFixed(2)}×` : `${m < 10 ? m.toFixed(1) : Math.round(m)}×`;

/** The arithmetic in words, e.g. "$2B exit ÷ $141M post-money = 14.2× · after 30% dilution = 9.9×". */
export function explain(c: CalcConfig, r: CalcResult, exitUsd: number, dilution: number, entryLabel: string): string {
  const d = Math.round(dilution * 100);
  let s = `${fmtBillions(exitUsd)} exit ÷ ${entryLabel} = ${r.raw.toFixed(1)}× · after ${d}% dilution = ${r.gross.toFixed(1)}×`;
  if (c.mode === 'carry') s += ` · after ${Math.round((c.carry ?? 0) * 100)}% carry = ${r.multiple.toFixed(2)}×`;
  return s;
}
