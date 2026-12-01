import { Image } from 'react-native';

import { COMPANY_NAME } from '@/features/onboarding/introSlides';
import { useAppTheme } from '@/theme/useAppTheme';

const LIGHT = require('@/assets/images/armix-astra.png');
const DARK = require('@/assets/images/armix-astra-dark.png');
const ASPECT = 1782 / 187;

/** The ARMIX ASTRA wordmark, in the right ink for light or dark mode. */
export function CompanyLogo({ width = 150 }: { width?: number }) {
  const { scheme } = useAppTheme();
  return (
    <Image
      source={scheme === 'dark' ? DARK : LIGHT}
      style={{ width, height: width / ASPECT }}
      resizeMode="contain"
      accessibilityRole="image"
      accessibilityLabel={COMPANY_NAME}
    />
  );
}
