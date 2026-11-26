import { create } from 'zustand';

import {
  EMPTY_PROFILE_FORM,
  type ParsedProfileForm,
  type ProfileFormValues,
} from '@/features/profile/profileValidation';

/** In-memory draft carried across onboarding steps; persisted only on the final step. */
interface OnboardingState {
  values: ProfileFormValues;
  parsed: ParsedProfileForm | null;
  update: (patch: Partial<ProfileFormValues>) => void;
  setParsed: (p: ParsedProfileForm) => void;
  reset: () => void;
}

export const useOnboardingStore = create<OnboardingState>((set) => ({
  values: EMPTY_PROFILE_FORM,
  parsed: null,
  update: (patch) => set((s) => ({ values: { ...s.values, ...patch } })),
  setParsed: (parsed) => set({ parsed }),
  reset: () => set({ values: EMPTY_PROFILE_FORM, parsed: null }),
}));
