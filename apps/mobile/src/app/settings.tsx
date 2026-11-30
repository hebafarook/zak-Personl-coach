import { router } from 'expo-router';
import { Button, Card, Chips, Screen, T } from '../components/ui';
import { useSession } from '../lib/session';

export default function Settings() {
  const { t, locale, setLocale, scheme, setScheme, signOut, me } = useSession();
  return (
    <Screen>
      <T variant="h1" accessibilityRole="header">{t('settings')}</T>
      <Card>
        <T variant="small">{me?.user.email}</T>
        <Chips label={t('language')} options={[{ value: 'en', label: 'English' }, { value: 'ar', label: 'العربية' }]} value={locale} onChange={setLocale} />
        <Chips label={t('theme')} options={[{ value: 'dark', label: t('dark') }, { value: 'light', label: t('light') }]} value={scheme} onChange={setScheme} />
      </Card>
      <Button variant="secondary" title={t('profileTitle')} onPress={() => router.push('/onboarding')} />
      <Button variant="secondary" title={t('reportTitle')} onPress={() => router.push('/report')} />
      <Button variant="danger" title={t('signOut')} onPress={async () => { await signOut(); router.replace('/welcome'); }} />
    </Screen>
  );
}
