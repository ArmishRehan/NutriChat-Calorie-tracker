import {
  cmToFeetInches,
  feetInchesToCm,
  formatHeight,
  formatVolume,
  formatWeight,
  kgToLb,
  lbToKg,
  mlToOz,
  ozToMl,
  parseDecimal,
  round,
} from '@/utils/units';

describe('units', () => {
  it('converts weight both ways', () => {
    expect(round(kgToLb(70), 1)).toBe(154.3);
    expect(round(lbToKg(154.3), 1)).toBe(70);
  });

  it('converts height both ways', () => {
    expect(round(feetInchesToCm(5, 9), 1)).toBe(175.3);
    expect(cmToFeetInches(175.3)).toEqual({ feet: 5, inches: 9 });
    // 182.8 cm = 71.97" → rounds to 72" → 6′0″, not 5′12″
    expect(cmToFeetInches(182.8)).toEqual({ feet: 6, inches: 0 });
  });

  it('converts volume both ways', () => {
    expect(round(mlToOz(250), 1)).toBe(8.5);
    expect(round(ozToMl(8), 0)).toBe(237);
  });

  it('rounds without float artefacts', () => {
    expect(round(0.1 + 0.2, 1)).toBe(0.3);
    expect(round(1.005, 2)).toBe(1.01);
  });

  it('parses decimals including comma separators', () => {
    expect(parseDecimal('72.4')).toBe(72.4);
    expect(parseDecimal(' 72,4 ')).toBe(72.4);
    expect(parseDecimal('.5')).toBe(0.5);
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal('abc')).toBeNull();
    expect(parseDecimal('1.2.3')).toBeNull();
  });

  it('formats for display', () => {
    expect(formatWeight(72.44, 'kg')).toBe('72.4 kg');
    expect(formatWeight(70, 'lb')).toBe('154.3 lb');
    expect(formatHeight(175.3, 'cm')).toBe('175 cm');
    expect(formatHeight(175.3, 'ft')).toBe('5′ 9″');
    expect(formatVolume(500, 'ml')).toBe('500 ml');
    expect(formatVolume(500, 'oz')).toBe('16.9 oz');
  });
});
