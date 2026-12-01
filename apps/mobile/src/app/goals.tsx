import { router } from 'expo-router';
import { useState } from 'react';
import { Button, Card, Chips, ErrorBox, Screen, T } from '../components/ui';
import { api } from '../lib/api';
import { programLabels, youthPrograms } from '../lib/i18n';
import { useSession } from '../lib/session';

const GOALS = ['fat_loss', 'muscle_gain', 'recomposition', 'strength', 'endurance', 'mobility', 'posture', 'sports_performance', 'general_health'];
const YOUTH_GOALS = ['sports_performance', 'strength', 'endurance', 'mobility', 'posture', 'general_health'];
const REGIONS = ['glutes', 'core', 'shoulders', 'chest', 'upper_back', 'quads', 'hamstrings', 'biceps', 'triceps', 'calves'];

export default function Goals() {
  const { t, me, locale, refresh } = useSession();
  const minor = !!me?.isMinor;
  const [programType, setProgram] = useState<string | undefined>(me?.programType ?? undefined);
  const [primary, setPrimary] = useState<string | undefined>(me?.goals?.primary);
  const [focus, setFocus] = useState<string[]>(me?.goals?.focusRegions ?? []);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const programs = Object.keys(programLabels).filter((k) => !minor || youthPrograms.includes(k));

  async function save() {
    setBusy(true); setError(null);
    try {
      await api('/goals', { method: 'PUT', body: { programType, goals: { primary, focusRegions: focus } } });
      await refresh();
      router.replace('/assessment');
    } catch (e) { setError(e); } finally { setBusy(false); }
  }

  return (
    <Screen>
      <T variant="h1" accessibilityRole="header">{t('goalsTitle')}</T>
      {programs.map((k) => (
        <Card key={k} onPress={() => setProgram(k)} accessibilityLabel={programLabels[k][locale]} style={programType === k ? { borderColor: '#2F8CFF', borderWidth: 2 } : undefined}>
          <T variant="h3">{programLabels[k][locale]}</T>
        </Card>
      ))}
      <Card>
        <Chips label={t('primaryGoal')} options={(minor ? YOUTH_GOALS : GOALS).map((g) => ({ value: g, label: g.replace(/_/g, ' ') }))} value={primary} onChange={setPrimary} />
        <Chips multi label={t('focusAreas')} options={REGIONS.map((g) => ({ value: g, label: g.replace(/_/g, ' ') }))} value={focus} onChange={setFocus} />
      </Card>
      <ErrorBox error={error} />
      <Button testID="save-goals" title={t('startAssessment')} onPress={save} loading={busy} disabled={!programType || !primary} />
    </Screen>
  );
}
