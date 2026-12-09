import { describe, expect, it } from 'vitest';
import { compute, computeFeeOption, explain, fmtIrr, fmtMoney, fmtMultiple, sliderToValue, valueToSlider, type CalcConfig } from '../../src/lib/calc';

const adv: CalcConfig = { mode: 'gross', entryUsd: 141e6, sliderMinUsd: 0.5e9, sliderMaxUsd: 25e9 };

describe('returns calculator', () => {
  it('$2B exit, 30% dilution → 9.9× and $500K → $5M gross (prototype behaviour)', () => {
    const r = compute(adv, 2e9, 0.3, 500_000);
    expect(fmtMultiple(r.multiple, 'gross')).toBe('9.9×');
    expect(fmtMoney(r.value)).toBe('$5M');
    expect(explain(adv, r, 2e9, 0.3, '$141M post-money')).toBe('$2B exit ÷ $141M post-money = 14.2× · after 30% dilution = 9.9×');
  });

  it('other presets', () => {
    expect(fmtMultiple(compute(adv, 1.5e9, 0.3, 1).multiple, 'gross')).toBe('7.4×');
    expect(fmtMultiple(compute(adv, 20e9, 0.3, 1).multiple, 'gross')).toBe('99×');
  });

  it('carry mode applies carry to gains only', () => {
    const c: CalcConfig = { ...adv, mode: 'carry', carry: 0.2 };
    expect(compute(c, 282e6, 0, 1).multiple).toBeCloseTo(1.8);
    expect(compute(c, 70.5e6, 0, 1).multiple).toBeCloseTo(0.5);
  });

  it('log slider round-trips', () => {
    expect(sliderToValue(0, adv)).toBeCloseTo(0.5e9);
    expect(sliderToValue(1000, adv)).toBeCloseTo(25e9);
    expect(sliderToValue(valueToSlider(2e9, adv), adv) / 2e9).toBeCloseTo(1, 2);
  });

  it('formats money', () => {
    expect(fmtMoney(500_000)).toBe('$500K');
    expect(fmtMoney(12.5e6)).toBe('$12.5M');
    expect(fmtMoney(141e6)).toBe('$141M');
  });
});

describe('fee-options calculator (Etched prototype maths)', () => {
  const opt1 = { label: 'Option 1', adminFee: 0.02, annualFee: 0.01, annualFeeYears: 5, oneTimeFee: 0, carry: 0, largeCheck: { overUsd: 10e6, annualFeeCut: 0.01, carryCut: 0 } };
  const opt2 = { label: 'Option 2', adminFee: 0.02, annualFee: 0, annualFeeYears: 10, oneTimeFee: 0.01, carry: 0.1, carryStep: { aboveMultiple: 3, extra: 0.05 }, largeCheck: { overUsd: 10e6, annualFeeCut: 0, carryCut: 0.025 } };
  // Reference: the prototype's formulas, written out.
  const proto = (v: number, Y: number, d: number, C: number) => {
    const big = C > 10e6, g = (v / 40) * (1 - d);
    const n1 = C * (1 - (0.02 + (big ? 0 : 0.01) * Math.min(Y, 5))) * g;
    const p2 = C * 0.97 * g, n2 = p2 - ((big ? 0.075 : 0.1) * Math.max(p2 - C, 0) + 0.05 * Math.max(p2 - 3 * C, 0));
    return [n1, n2];
  };
  for (const [v, Y, d, C] of [[80, 4, 0.2, 1e6], [20, 8, 0.2, 1e6], [150, 2, 0.3, 25e6], [300, 6, 0, 5e6], [40, 1, 0.5, 11e6]] as const) {
    it(`matches at $${v}B, ${Y} years, ${d * 100}% dilution, $${C / 1e6}M`, () => {
      const [n1, n2] = proto(v, Y, d, C);
      expect(computeFeeOption(opt1, 40e9, v * 1e9, d, Y, C).net).toBeCloseTo(n1!, 2);
      expect(computeFeeOption(opt2, 40e9, v * 1e9, d, Y, C).net).toBeCloseTo(n2!, 2);
    });
  }
  it('upfront annual fees: the multiple ignores years until exit, IRR does not', () => {
    const up = { ...opt1, annualFeeUpfront: true };
    const a = computeFeeOption(up, 40e9, 80e9, 0.2, 2, 1e6), b = computeFeeOption(up, 40e9, 80e9, 0.2, 10, 1e6);
    expect(a.feeShare).toBeCloseTo(0.07, 10);
    expect(a.net).toBeCloseTo(b.net, 6);
    expect(a.net).toBeCloseTo(1e6 * 0.93 * 1.6, 2);
    expect(a.irr).toBeCloseTo(Math.sqrt(1.488) - 1, 10);
    expect(b.irr).toBeLessThan(a.irr);
    expect(fmtIrr(a.irr)).toBe('22%');
  });
  it('default view: $80B, 4 years, 20% dilution, $1M gives 1.50× ($1.504M) and 1.50× ($1.497M)', () => {
    expect(computeFeeOption(opt1, 40e9, 80e9, 0.2, 4, 1e6).multiple.toFixed(2)).toBe('1.50');
    expect(computeFeeOption(opt2, 40e9, 80e9, 0.2, 4, 1e6).net).toBeCloseTo(1_496_800, 0);
  });
});
