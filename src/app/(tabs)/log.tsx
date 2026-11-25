import { AppText } from '@/components/AppText';
import { EmptyState } from '@/components/EmptyState';
import { Screen } from '@/components/Screen';

export default function LogScreen() {
  return (
    <Screen>
      <AppText variant="title">Log</AppText>
      <EmptyState
        icon="chatbubbles-outline"
        title="Chat to log food"
        message={'Try “2 roti, 1 katori daal and salad for lunch” (Milestone 3).'}
      />
    </Screen>
  );
}
