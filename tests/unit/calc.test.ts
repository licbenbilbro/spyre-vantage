import { describe, expect, it } from 'vitest';
import { compute, explain, fmtMoney, fmtMultiple, sliderToValue, valueToSlider, type CalcConfig } from '../../src/lib/calc';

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
