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

/* ---------- Fee-options calculator (Etched): net multiples under two fee structures ---------- */

export interface FeeOptionRule {
  label: string;
  adminFee: number;
  annualFee: number;
  annualFeeYears: number;
  annualFeeUpfront?: boolean | undefined;
  oneTimeFee: number;
  carry: number;
  carryStep?: { aboveMultiple: number; extra: number } | undefined;
  hurdle?: number | undefined;
  largeCheck?: { overUsd: number; annualFeeCut: number; carryCut: number } | undefined;
}

export interface FeeOptionResult {
  label: string;
  /** Fees taken from the commitment, as a fraction of it. */
  feeShare: number;
  /** Value after fees, before carry. */
  beforeCarry: number;
  carryUsd: number;
  net: number;
  multiple: number;
  /** Annual rate of return: the net multiple spread over the years until exit (one payment in, one out). */
  irr: number;
  largeCheck: boolean;
}

/**
 * Fees come out of the commitment, so only the rest is invested; carry is charged on profit
 * over the commitment, with any step-up charged on gains above the step's multiple.
 * Same maths as the Etched prototype (reference/etched.html).
 */
export function computeFeeOption(o: FeeOptionRule, entryUsd: number, exitUsd: number, dilution: number, years: number, investment: number): FeeOptionResult {
  const big = !!o.largeCheck && investment > o.largeCheck.overUsd;
  const annual = Math.max(0, o.annualFee - (big ? o.largeCheck!.annualFeeCut : 0));
  const feeShare = o.adminFee + o.oneTimeFee + annual * (o.annualFeeUpfront ? o.annualFeeYears : Math.min(years, o.annualFeeYears));
  const gross = (exitUsd / entryUsd) * (1 - dilution);
  const beforeCarry = investment * (1 - feeShare) * gross;
  const carry = Math.max(0, o.carry - (big ? o.largeCheck!.carryCut : 0));
  let carryUsd = carry * Math.max(beforeCarry - investment, 0);
  // A hurdle compounding yearly, with a full catch-up: no carry below it, then carry up to the
  // full share of profit, but never so much that the investor ends up below the hurdle.
  if (o.hurdle !== undefined) {
    const hurdleUsd = investment * Math.pow(1 + o.hurdle, years);
    carryUsd = beforeCarry > hurdleUsd ? Math.min(carryUsd, beforeCarry - hurdleUsd) : 0;
  }
  if (o.carryStep) carryUsd += o.carryStep.extra * Math.max(beforeCarry - o.carryStep.aboveMultiple * investment, 0);
  const net = beforeCarry - carryUsd;
  const multiple = net / investment;
  const irr = multiple > 0 ? Math.pow(multiple, 1 / Math.max(years, 1)) - 1 : -1;
  return { label: o.label, feeShare, beforeCarry, carryUsd, net, multiple, irr, largeCheck: big };
}

/** An exit value: "$500M" below $1B, otherwise as fmtBillions ("$2.1B", "$25B"). */
export function fmtExit(usd: number): string {
  return usd >= 1e9 ? fmtBillions(usd) : `$${Math.round(usd / 1e6)}M`;
}

/** "$901K", "$1.23M", "$141M" (two decimals below $100M). */
export function fmtMoneyFine(usd: number): string {
  if (usd >= 1e6) return `$${+(usd / 1e6).toFixed(usd >= 1e8 ? 0 : 2)}M`;
  return `$${Math.round(usd / 1e3)}K`;
}

/**
 * The fee calculator's arithmetic in words. One option: "$2.1B ÷ $141M post-money = 14.9× · after
 * 30% dilution = 10.43× gross · management fees: 4% of commitment · carry: $901K". Two options:
 * each option's fees and carry side by side.
 */
export function feeMath(rs: FeeOptionResult[], entryUsd: number, entryLabel: string, exitUsd: number, dilution: number): string {
  const gross = (exitUsd / entryUsd) * (1 - dilution);
  const d = Math.round(dilution * 100);
  if (rs.length === 1) {
    const a = rs[0]!;
    return `${fmtExit(exitUsd)} ÷ ${entryLabel} = ${(exitUsd / entryUsd).toFixed(1)}× · after ${d}% dilution = ${gross.toFixed(2)}× gross · management fees: ${+(a.feeShare * 100).toFixed(1)}% of commitment · carry: ${fmtMoneyFine(a.carryUsd)}`;
  }
  const [a, b] = rs as [FeeOptionResult, FeeOptionResult];
  return (
    `${fmtExit(exitUsd)} ÷ ${entryLabel} = ${(exitUsd / entryUsd).toFixed(2)}× · after ${d}% dilution = ${gross.toFixed(2)}× gross · ` +
    `${a.label} fees: ${+(a.feeShare * 100).toFixed(1)}% of commitment${a.carryUsd ? ` plus carry of ${fmtMoney(a.carryUsd)}` : ''} · ` +
    `${b.label}: ${+(b.feeShare * 100).toFixed(1)}%${b.carryUsd ? ` plus carry of ${fmtMoney(b.carryUsd)}` : ''}` +
    (a.largeCheck || b.largeCheck ? ' · large-check discounts applied' : '')
  );
}

/** An IRR as a whole percentage, e.g. "11%" or "-4%". */
export function fmtIrr(irr: number): string {
  return `${Math.round(irr * 100)}%`;
}
