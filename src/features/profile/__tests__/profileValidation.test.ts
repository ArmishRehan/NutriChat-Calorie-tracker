import {
  EMPTY_PROFILE_FORM,
  profileToFormValues,
  validateProfileForm,
  type ProfileFormValues,
} from '@/features/profile/profileValidation';

const metric = { weight: 'kg', height: 'cm' } as const;
const imperial = { weight: 'lb', height: 'ft' } as const;
const today = new Date(2026, 10, 25);

const valid: ProfileFormValues = {
  ...EMPTY_PROFILE_FORM,
  name: 'Ali',
  sex: 'male',
  dateOfBirth: '1995-03-10',
  heightCm: '175',
  weight: '82,5',
  targetWeight: '75',
  activityLevel: 'light',
  goal: 'lose',
  rateKgPerWeek: 0.5,
};

describe('validateProfileForm', () => {
  it('accepts a valid metric form', () => {
    const r = validateProfileForm(valid, metric, today);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.weightKg).toBe(82.5);
      expect(r.value.profile.heightCm).toBe(175);
      expect(r.value.profile.targetWeightKg).toBe(75);
    }
  });

  it('converts imperial input to metric', () => {
    const r = validateProfileForm(
      { ...valid, heightFt: '5', heightIn: '9', weight: '180', targetWeight: '165' },
      imperial,
      today,
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.profile.heightCm).toBe(175.3);
      expect(r.value.weightKg).toBe(81.6);
    }
  });

  it('reports every missing field on an empty form', () => {
    const r = validateProfileForm(EMPTY_PROFILE_FORM, metric, today);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(Object.keys(r.errors).sort()).toEqual(
        ['activityLevel', 'dateOfBirth', 'goal', 'height', 'name', 'sex', 'weight'].sort(),
      );
      expect(r.errors.height).toBe('Enter your height');
    }
  });

  it('rejects out-of-range values', () => {
    const r = validateProfileForm({ ...valid, heightCm: '50', weight: '500' }, metric, today);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.height).toMatch(/100–250/);
      expect(r.errors.weight).toMatch(/30–300/);
    }
  });

  it('rejects ages outside 13–100', () => {
    const r = validateProfileForm({ ...valid, dateOfBirth: '2020-01-01' }, metric, today);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.dateOfBirth).toMatch(/13 and 100/);
  });

  it('checks target weight direction against the goal', () => {
    const r = validateProfileForm({ ...valid, targetWeight: '90' }, metric, today);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.targetWeight).toMatch(/below/);
  });

  it('target weight is optional and rate is 0 for maintain', () => {
    const r = validateProfileForm({ ...valid, goal: 'maintain', targetWeight: '' }, metric, today);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.profile.targetWeightKg).toBeNull();
      expect(r.value.profile.targetRateKgPerWeek).toBe(0);
    }
  });

  it('round-trips through profileToFormValues', () => {
    const r = validateProfileForm(valid, metric, today);
    if (!r.ok) throw new Error('expected valid');
    const back = profileToFormValues(r.value.profile, r.value.weightKg, metric);
    expect(validateProfileForm(back, metric, today)).toEqual(r);
  });
});
