import { router } from 'expo-router';
import { useState } from 'react';
import { Bullets, Button, Card, Chips, ErrorBox, NumberInput, Scale, Screen, T } from '../components/ui';
import { api } from '../lib/api';
import { useSession } from '../lib/session';

const AREAS = ['knee', 'low_back', 'shoulder', 'wrist', 'hip', 'ankle', 'neck'];

export default function CheckIn() {
  const { t, c } = useSession();
  const [f, setF] = useState<any>({ sleepHours: 7, energy: 7, soreness: 3, stress: 4, feelsReady: true, painPresent: false, areas: [], severity: 3 });
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (v: any) => setF((s: any) => ({ ...s, [k]: v }));
  async function save() {
    setBusy(true); setError(null);
    try {
      const r = await api('/checkins', { body: { sleepHours: f.sleepHours ?? 0, energy: f.energy, soreness: f.soreness, stress: f.stress, feelsReady: f.feelsReady, pain: { present: f.painPresent, areas: f.painPresent ? f.areas : [], severity: f.painPresent ? f.severity : undefined } } });
      setResult(r.result);
    } catch (e) { setError(e); } finally { setBusy(false); }
  }
  if (result) return (
    <Screen>
      <T variant="h1">{t('readiness')}: {result.score}</T>
      <Card style={{ borderColor: result.decision === 'professional_evaluation' ? c.danger : c.border }}>
        <T variant="h3">{result.decision.replace(/_/g, ' ')}</T>
        <Bullets items={result.reasons} />
      </Card>
      <Button title={t('continue')} onPress={() => router.back()} />
    </Screen>
  );
  return (
    <Screen>
      <T variant="h1" accessibilityRole="header">{t('checkIn')}</T>
      <Card>
        <NumberInput label={t('sleep')} value={f.sleepHours} onChange={set('sleepHours')} />
        <Scale label={t('energy')} value={f.energy} onChange={set('energy')} />
        <Scale label={t('soreness')} value={f.soreness} onChange={set('soreness')} min={0} />
        <Scale label={t('stress')} value={f.stress} onChange={set('stress')} />
        <Chips label={t('readyToTrain')} options={[{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }]} value={f.feelsReady ? 'yes' : 'no'} onChange={(v: string) => set('feelsReady')(v === 'yes')} />
        <Chips label={t('pain')} options={[{ value: 'no', label: 'No' }, { value: 'yes', label: 'Yes' }]} value={f.painPresent ? 'yes' : 'no'} onChange={(v: string) => set('painPresent')(v === 'yes')} />
        {f.painPresent ? <><Chips multi label={t('painAreas')} options={AREAS.map((a) => ({ value: a, label: a.replace('_', ' ') }))} value={f.areas} onChange={set('areas')} /><Scale label={t('severity')} value={f.severity} onChange={set('severity')} min={0} /></> : null}
      </Card>
      <ErrorBox error={error} />
      <Button testID="save-checkin" title={t('save')} onPress={save} loading={busy} />
    </Screen>
  );
}
