import { Redirect } from 'expo-router';
import { useSession } from '@/lib/session';

export default function Index() {
  const { user } = useSession();
  if (!user) return <Redirect href="/welcome" />;
  return <Redirect href={user.role === 'vendor' ? '/home' : '/feed'} />;
}
