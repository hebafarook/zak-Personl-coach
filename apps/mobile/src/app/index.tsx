import { Redirect } from 'expo-router';
import { useSession } from '../lib/session';

export default function Index() {
  const { token, me } = useSession();
  if (!token || !me) return <Redirect href="/welcome" />;
  if (!me.profile) return <Redirect href="/onboarding" />;
  if (!me.programType) return <Redirect href="/goals" />;
  if (!me.hasProgram) return <Redirect href="/assessment" />;
  return <Redirect href="/today" />;
}
