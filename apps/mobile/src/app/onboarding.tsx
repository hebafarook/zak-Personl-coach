import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Button, Card, Chips, ErrorBox, Input, NumberInput, Screen, T } from '../components/ui';
import { api } from '../lib/api';
import { useSession } from '../lib/session';

const EQUIP = ['dumbbells', 'bands', 'kettlebell', 'stability_ball', 'foam_roller', 'bench', 'pullup_bar', 'box', 'cones', 'soccer_ball', 'treadmill', 'bike'];
const ageOf = (dob: string) => { const d = new Date(dob); if (isNaN(+d)) return null; const n = new Date(); let a = n.getFullYear() - d.getFullYear(); if (n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) a--; return a; };

export default function Onboarding() {
  const { t, me, locale, setLocale, refresh } = useSession();
  const p = me?.profile ?? {};
  const [f, setF] = useState<any>({
    name: p.name ?? '', dateOfBirth: p.dateOfBirth ?? '', sex: p.sex, units: p.units ?? 'metric', experience: p.experience ?? 'beginner', activityLevel: p.activityLevel ?? 'light',
    trainingDays: p.trainingDays ?? 4, sessionMinutes: p.sessionMinutes ?? 45, access: p.access ?? 'gym', equipment: p.equipment ?? [], occupation: p.occupation ?? '',
    height: p.heightCm, weight: p.weightKg, guardianName: p.guardianConsent?.guardianName ?? '', guardianEmail: p.guardianConsent?.guardianEmail ?? '', guardianOk: !!p.guardianConsent,
  });
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (v: any) => setF((s: any) => ({ ...s, [k]: v }));
  const age = useMemo(() => (/^\d{4}-\d{2}-\d{2}$/.test(f.dateOfBirth) ? ageOf(f.dateOfBirth) : null), [f.dateOfBirth]);
  const minor = age !== null && age < 18;
  const imperial = f.units === 'imperial';

  async function save() {
    setBusy(true); setError(null);
    try {
      const heightCm = imperial ? f.height * 2.54 : f.height;
      const weightKg = imperial ? f.weight * 0.453592 : f.weight;
      const category = minor ? 'youth_athlete' : f.sex === 'male' ? 'adult_man' : 'adult_woman';
      await api('/profile', { method: 'PUT', body: {
        name: f.name, dateOfBirth: f.dateOfBirth, category, sex: f.sex, heightCm: Math.round(heightCm * 10) / 10, weightKg: Math.round(weightKg * 10) / 10,
        units: f.units, experience: f.experience, activityLevel: f.activityLevel, occupation: f.occupation || undefined, locale, trainingDays: f.trainingDays, sessionMinutes: f.sessionMinutes,
        access: f.access, equipment: f.access === 'gym' ? [] : f.equipment, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        guardianConsent: minor && f.guardianOk ? { guardianName: f.guardianName, guardianEmail: f.guardianEmail, consentedAt: new Date().toISOString() } : null,
      } });
      await refresh();
      router.replace('/goals');
    } catch (e) { setError(e); } finally { setBusy(false); }
  }

  const valid = f.name && age !== null && age >= 8 && f.sex && f.height && f.weight && (!minor || (f.guardianOk && f.guardianName && f.guardianEmail));
  return (
    <Screen>
      <T variant="h1" accessibilityRole="header">{t('profileTitle')}</T>
      <Card>
        <Input testID="name" label={t('name')} value={f.name} onChangeText={set('name')} />
        <Input testID="dob" label={t('dob')} value={f.dateOfBirth} onChangeText={set('dateOfBirth')} placeholder="1995-04-20" />
        <Chips label={t('sex')} options={[{ value: 'female', label: t('female') }, { value: 'male', label: t('male') }]} value={f.sex} onChange={set('sex')} />
        <Chips label={t('units')} options={[{ value: 'metric', label: t('metric') }, { value: 'imperial', label: t('imperial') }]} value={f.units} onChange={set('units')} />
        <NumberInput testID="height" label={t('height')} unit={imperial ? 'in' : 'cm'} value={f.height} onChange={set('height')} />
        <NumberInput testID="weight" label={t('weight')} unit={imperial ? 'lb' : 'kg'} value={f.weight} onChange={set('weight')} />
        <Chips label={t('language')} options={[{ value: 'en', label: 'English' }, { value: 'ar', label: 'العربية' }]} value={locale} onChange={setLocale} />
      </Card>
      {minor ? (
        <Card>
          <T variant="h3">{t('guardianTitle')}</T>
          <T variant="small">{t('guardianText')}</T>
          <Input label={t('guardianName')} value={f.guardianName} onChangeText={set('guardianName')} />
          <Input label={t('guardianEmail')} value={f.guardianEmail} onChangeText={set('guardianEmail')} autoCapitalize="none" keyboardType="email-address" />
          <Chips multi options={[{ value: 'ok', label: t('guardianConfirm') }]} value={f.guardianOk ? ['ok'] : []} onChange={(v: string[]) => set('guardianOk')(v.includes('ok'))} />
        </Card>
      ) : null}
      <Card>
        <Chips label={t('experience')} options={['none', 'beginner', 'intermediate', 'advanced'].map((v) => ({ value: v, label: v }))} value={f.experience} onChange={set('experience')} />
        <Chips label={t('activity')} options={['sedentary', 'light', 'moderate', 'very_active'].map((v) => ({ value: v, label: v.replace('_', ' ') }))} value={f.activityLevel} onChange={set('activityLevel')} />
        <Input label="Occupation" value={f.occupation} onChangeText={set('occupation')} />
        <Chips label={t('days')} options={[2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: String(n) }))} value={String(f.trainingDays)} onChange={(v: string) => set('trainingDays')(Number(v))} />
        <Chips label={t('minutes')} options={[20, 30, 45, 60, 75, 90].map((n) => ({ value: String(n), label: String(n) }))} value={String(f.sessionMinutes)} onChange={(v: string) => set('sessionMinutes')(Number(v))} />
        <Chips label={t('access')} options={[{ value: 'gym', label: t('gym') }, { value: 'home', label: t('home') }, { value: 'both', label: t('both') }]} value={f.access} onChange={set('access')} />
        {f.access !== 'gym' ? <Chips multi label={t('equipment')} options={EQUIP.map((v) => ({ value: v, label: v.replace('_', ' ') }))} value={f.equipment} onChange={set('equipment')} /> : null}
      </Card>
      <ErrorBox error={error} />
      <Button testID="save-profile" title={t('continue')} onPress={save} loading={busy} disabled={!valid} />
    </Screen>
  );
}
