import { AppText } from '@/components/AppText';
import { EmptyState } from '@/components/EmptyState';
import { Screen } from '@/components/Screen';

export default function ProgressScreen() {
  return (
    <Screen>
      <AppText variant="title">Progress</AppText>
      <EmptyState
        icon="trending-down-outline"
        title="No data yet"
        message="Weight trend, calorie history and weekly reports land here (Milestone 7)."
      />
    </Screen>
  );
}
