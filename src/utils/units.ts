/** Unit conversions. Everything is stored metric; these are for input/display only. */

export const KG_PER_LB = 0.45359237;
export const CM_PER_INCH = 2.54;
export const ML_PER_FL_OZ = 29.5735295625;

export type WeightUnit = 'kg' | 'lb';
export type HeightUnit = 'cm' | 'ft';
export type VolumeUnit = 'ml' | 'oz';

export const lbToKg = (lb: number): number => lb * KG_PER_LB;
export const kgToLb = (kg: number): number => kg / KG_PER_LB;

export const mlToOz = (ml: number): number => ml / ML_PER_FL_OZ;
export const ozToMl = (oz: number): number => oz * ML_PER_FL_OZ;

export function feetInchesToCm(feet: number, inches: number): number {
  return (feet * 12 + inches) * CM_PER_INCH;
}

/** Splits a height into whole feet and inches rounded to 0.5. Handles the 11.75" → next foot carry. */
export function cmToFeetInches(cm: number): { feet: number; inches: number } {
  const totalInches = Math.round((cm / CM_PER_INCH) * 2) / 2;
  const feet = Math.floor(totalInches / 12);
  const inches = totalInches - feet * 12;
  return { feet, inches };
}

/** Rounds to `decimals` places, avoiding floating-point artefacts like 0.30000000000000004. */
export function round(value: number, decimals = 0): number {
  const f = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * f) / f;
}

/** Parses user-typed numbers; accepts "72,4" (comma decimal) and trims spaces. */
export function parseDecimal(input: string): number | null {
  const s = input.trim().replace(',', '.');
  if (s === '' || !/^-?\d*\.?\d+$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function formatWeight(kg: number, unit: WeightUnit): string {
  return unit === 'kg' ? `${round(kg, 1)} kg` : `${round(kgToLb(kg), 1)} lb`;
}

export function formatHeight(cm: number, unit: HeightUnit): string {
  if (unit === 'cm') return `${round(cm)} cm`;
  const { feet, inches } = cmToFeetInches(cm);
  return `${feet}′ ${inches}″`;
}

export function formatVolume(ml: number, unit: VolumeUnit): string {
  return unit === 'ml' ? `${round(ml)} ml` : `${round(mlToOz(ml), 1)} oz`;
}
