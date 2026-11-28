import { Redirect } from 'expo-router';

/** Placeholder: the "+" tab opens /listing/new as a modal (see the tab listener). */
export default function AddTab() {
  return <Redirect href="/listing/new" />;
}
