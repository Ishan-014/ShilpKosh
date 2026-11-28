import { useRouter } from 'expo-router';
import { Button, Empty, Screen } from '@/components/ui';

export default function NotFound() {
  const router = useRouter();
  return (
    <Screen style={{ justifyContent: 'center' }}>
      <Empty icon="compass-outline" text="404" action={<Button title="ShilpKosh" onPress={() => router.replace('/')} />} />
    </Screen>
  );
}
