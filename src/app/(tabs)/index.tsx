import { AppText } from '@/components/AppText';
import { EmptyState } from '@/components/EmptyState';
import { Screen } from '@/components/Screen';

export default function TodayScreen() {
  return (
    <Screen>
      <AppText variant="title">Today</AppText>
      <EmptyState
        icon="restaurant-outline"
        title="Nothing logged yet"
        message="Your calorie ring, macros and meals will appear here (Milestone 4)."
      />
    </Screen>
  );
}
