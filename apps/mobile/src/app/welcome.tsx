import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Chips, ErrorBox, Input, Screen, T } from '../components/ui';
import { api } from '../lib/api';
import { useSession } from '../lib/session';

export default function Welcome() {
  const { t, c, signIn, locale, setLocale } = useSession();
  const [mode, setMode] = useState<'signup' | 'signin'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit() {
    setBusy(true); setError(null);
    try {
      const r = await api<{ token: string }>(mode === 'signup' ? '/auth/register' : '/auth/login', { body: { email, password } });
      await signIn(r.token);
      router.replace('/');
    } catch (e) { setError(e); } finally { setBusy(false); }
  }

  return (
    <Screen>
      <View style={{ alignItems: 'flex-end' }}>
        <Chips options={[{ value: 'en', label: 'English' }, { value: 'ar', label: 'العربية' }]} value={locale} onChange={setLocale} />
      </View>
      <View style={{ paddingVertical: 32, gap: 8 }}>
        <T variant="h1" style={{ fontSize: 40, letterSpacing: 2 }} accessibilityRole="header">ZAK <T variant="h1" color={c.accent} style={{ fontSize: 40, letterSpacing: 2 }}>COACH</T></T>
        <T variant="h3" color={c.muted}>{t('tagline')}</T>
        <T style={{ marginTop: 12 }}>{t('promise')}</T>
      </View>
      <Card>
        <T variant="h2">{mode === 'signup' ? t('signUp') : t('signIn')}</T>
        <Input testID="email" label={t('email')} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
        <Input testID="password" label={t('password')} value={password} onChangeText={setPassword} secureTextEntry autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} />
        <ErrorBox error={error} />
        <Button testID="submit-auth" title={mode === 'signup' ? t('signUp') : t('signIn')} onPress={submit} loading={busy} disabled={!email || password.length < 8} />
        <Button variant="ghost" title={mode === 'signup' ? t('haveAccount') : t('needAccount')} onPress={() => setMode(mode === 'signup' ? 'signin' : 'signup')} />
        <Button variant="secondary" title={`${t('continueApple')} · ${t('comingSoon')}`} disabled />
        <Button variant="secondary" title={`${t('continueGoogle')} · ${t('comingSoon')}`} disabled />
      </Card>
    </Screen>
  );
}
