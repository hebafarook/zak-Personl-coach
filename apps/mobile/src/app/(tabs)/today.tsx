import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Bar, Bullets, Button, Card, ErrorBox, Loading, Pill, Row, Screen, T } from '../../components/ui';
import { api } from '../../lib/api';
import { useApi } from '../../lib/hooks';
import { programLabels } from '../../lib/i18n';
import { useSession } from '../../lib/session';

export default function Today() {
  const { t, c, me, locale } = useSession();
  const { data, error, loading, reload } = useApi<any>('/today');
  const [busy, setBusy] = useState(false);
  const [startErr, setStartErr] = useState<unknown>(null);
  if (loading && !data) return <Loading />;
  if (!data) return <Screen><ErrorBox error={error} onRetry={reload} /></Screen>;
  if (!data.program && !data.phase) return <Screen><T variant="h2">{t('startAssessment')}</T><Button title={t('startAssessment')} onPress={() => router.push('/assessment')} /></Screen>;
  const tpl = data.template;
  const r = data.readiness;

  async function start(photo = false) {
    setBusy(true); setStartErr(null);
    try { const w = await api('/workouts', { body: { date: data.date } }); router.push(`/workout/${w.id}${photo ? '?photo=1' : ''}`); } catch (e) { setStartErr(e); } finally { setBusy(false); }
  }

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="label">{programLabels[data.programType]?.[locale]}</T>
        <Ionicons name="settings-outline" size={24} color={c.muted} onPress={() => router.push('/settings')} accessibilityLabel={t('settings')} />
      </Row>
      <T variant="h1" accessibilityRole="header">{me?.profile?.name?.split(' ')[0]}, {data.dayNumber ? `${t('day')} ${data.dayNumber}/${data.lengthDays}` : t('today')}</T>
      <Row style={{ flexWrap: 'wrap' }}>
        <Pill text={`${t('phase')} ${data.phase} · ${data.phaseName}`} />
        {data.milestone ? <Pill text={data.milestone} color={c.success} /> : null}
        {data.photoDay ? <Pill text={t('photoDay')} color={c.warn} /> : null}
      </Row>
      <Card>
        <Row style={{ justifyContent: 'space-between' }}><T variant="label">{t('completion')}</T><T variant="small">{data.completion.confirmed}/{data.completion.planned}</T></Row>
        <Bar pct={data.completion.pct} color={c.success} />
      </Card>
      {data.needsCheckIn ? (
        <Card onPress={() => router.push('/checkin')} accessibilityLabel={t('checkIn')} style={{ borderColor: c.accent }}>
          <T variant="h3">{t('checkIn')}</T><T variant="small">{data.recovery}</T>
        </Card>
      ) : (
        <Card onPress={() => router.push('/checkin')}>
          <Row style={{ justifyContent: 'space-between' }}><T variant="label">{t('readiness')}</T><T variant="h2" color={r.score >= 70 ? c.success : r.score >= 50 ? c.warn : c.danger}>{r.score}</T></Row>
          <Bar pct={r.score} color={r.score >= 70 ? c.success : r.score >= 50 ? c.warn : c.danger} />
          <T variant="small">{r.decision.replace(/_/g, ' ')} — {r.reasons.join(' ')}</T>
        </Card>
      )}
      {data.blockedReason ? <Card style={{ borderColor: c.danger }}><T variant="h3" color={c.danger}>{t('professional')}</T><T>{data.blockedReason}</T></Card> : null}
      {tpl ? (
        <Card>
          <T variant="h2">{tpl.title}</T>
          <T variant="small">{tpl.focus} · ~{tpl.estimatedMinutes} {t('minutesShort')} · {tpl.muscleGroups.join(', ').replace(/_/g, ' ')}</T>
          {data.changes.length ? <><T variant="label" color={c.warn}>{t('todaysChanges')}</T><Bullets items={data.changes} /></> : null}
          {tpl.sections.map((s: any) => (
            <Card key={s.key} style={{ backgroundColor: c.surface2, padding: 12 }}>
              <T variant="label">{s.title}</T>
              {s.items.map((i: any) => <T key={i.exerciseId} variant="small" style={{ color: c.text }}>{i.exerciseId.replace(/^[a-z]+_/, '').replace(/_/g, ' ')} — {i.sets}×{i.reps}{i.timed ? 's' : ''}{i.loadKg ? ` @ ${i.loadKg} kg` : ''}</T>)}
            </Card>
          ))}
          <ErrorBox error={startErr} />
          <Button testID="start-workout" title={data.workout ? t('resumeWorkout') : t('startWorkout')} onPress={data.workout ? () => router.push(`/workout/${data.workout.id}`) : () => start()} loading={busy} disabled={data.workout?.status === 'confirmed'} />
          {data.workout?.status !== 'confirmed' ? <Button testID="photo-log" variant="secondary" title={`📷 ${t('logWithCamera')}`} onPress={data.workout ? () => router.push(`/workout/${data.workout.id}?photo=1`) : () => start(true)} disabled={busy} /> : null}
          {data.workout?.status === 'confirmed' ? <Pill text={t('confirmed')} color={c.success} /> : null}
        </Card>
      ) : !data.blockedReason ? <Card><T variant="h2">{t('restDay')}</T><T variant="small">{data.recovery}</T></Card> : null}
      {data.nutrition?.calories ? (
        <Card onPress={() => router.push('/nutrition')}>
          <T variant="label">{t('nutrition')} · {t('estimate')}</T>
          <T variant="h3">{data.nutrition.calories} kcal · {data.nutrition.proteinG} g {t('protein')}</T>
        </Card>
      ) : null}
      {data.nextMilestone && !data.milestone ? <Card><T variant="label">{t('milestone')}</T><T>{data.nextMilestone.milestone} — {data.nextMilestone.date}</T></Card> : null}
      <Row>
        <Button variant="secondary" title={t('talkToZak')} onPress={() => router.push('/zak')} style={{ flex: 1 }} />
        <Button variant="secondary" title={t('exerciseLibrary')} onPress={() => router.push('/exercises')} style={{ flex: 1 }} />
      </Row>
    </Screen>
  );
}
