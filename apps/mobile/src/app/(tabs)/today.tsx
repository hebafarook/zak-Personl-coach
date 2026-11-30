import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Bar, Bullets, Button, Card, ErrorBox, Loading, Pill, Row, Screen, T } from '../../components/ui';
import { api } from '../../lib/api';
import { useApi } from '../../lib/hooks';
import { programLabels } from '../../lib/i18n';
import { useSession } from '../../lib/session';

export default function Today() {
  const { t, c, me, locale, rtl } = useSession();
  const { data, error, loading, reload } = useApi<any>('/today');
  const [busy, setBusy] = useState(false);
  const [startErr, setStartErr] = useState<unknown>(null);
  if (loading && !data) return <Loading />;
  if (!data) return <Screen><ErrorBox error={error} onRetry={reload} /></Screen>;
  if (!data.program && !data.phase) return <Screen><T variant="h2">{t('startAssessment')}</T><Button title={t('startAssessment')} onPress={() => router.push('/assessment')} /></Screen>;
  const tpl = data.template;
  const r = data.readiness;

  async function start(photo = false, exerciseId?: string) {
    setBusy(true); setStartErr(null);
    try {
      const wid = data.workout?.id ?? (await api('/workouts', { body: { date: data.date } })).id;
      router.push(`/workout/${wid}${photo ? '?photo=1' : exerciseId ? `?ex=${exerciseId}` : ''}`);
    } catch (e) { setStartErr(e); } finally { setBusy(false); }
  }
  const logs: Record<string, string> = data.workout?.exercises ?? {};
  const allItems: any[] = tpl ? tpl.sections.flatMap((s: any) => s.items) : [];
  const doneCount = allItems.filter((i) => logs[i.exerciseId]).length;
  const confirmedToday = data.workout?.status === 'confirmed';
  const dose = (i: any) => `${i.sets} × ${i.timed ? (i.reps >= 120 ? `${Math.round(i.reps / 60)} min` : `${i.reps}s`) : `${i.reps}`}${i.loadKg ? ` · ${i.loadKg} kg` : ''}`;
  const statusIcon = (st?: string) => (st === 'full' ? { name: 'checkmark-circle' as const, color: c.success } : st === 'partial' ? { name: 'ellipse-outline' as const, color: c.warn } : st === 'skipped' ? { name: 'remove-circle-outline' as const, color: c.muted } : { name: 'ellipse-outline' as const, color: c.border });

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
          <T variant="label">{t('todaysPlan')}</T>
          <T variant="h2">{tpl.title}</T>
          <T variant="small">{tpl.focus} · ~{tpl.estimatedMinutes} {t('minutesShort')} · {allItems.length} {t('exercisesList').toLowerCase()}</T>
          {data.workout ? <><Row style={{ justifyContent: 'space-between' }}><T variant="small">{doneCount}/{allItems.length} {t('wlDone')}</T>{confirmedToday ? <Pill text={t('confirmed')} color={c.success} /> : null}</Row><Bar pct={allItems.length ? (doneCount / allItems.length) * 100 : 0} color={c.success} /></> : null}
          {data.changes.length ? <><T variant="label" color={c.warn}>{t('todaysChanges')}</T><Bullets items={data.changes} /></> : null}
          {!confirmedToday ? <T variant="small">{t('tapToLog')}</T> : null}
          {tpl.sections.filter((s: any) => s.items.length).map((s: any) => (
            <View key={s.key} style={{ gap: 2 }}>
              <T variant="label" style={{ marginTop: 6 }}>{s.title}</T>
              {s.items.map((i: any) => {
                const ic = statusIcon(logs[i.exerciseId]);
                return (
                  <Pressable key={i.exerciseId} testID={`plan-item-${i.exerciseId}`} accessibilityRole="button" accessibilityLabel={`${i.name}, ${dose(i)}`} disabled={busy}
                    onPress={() => (confirmedToday ? router.push(`/workout/${data.workout.id}`) : start(false, i.exerciseId))}
                    style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 12, borderRadius: 12, backgroundColor: pressed ? c.surface2 : 'transparent' })}>
                    <Ionicons name={ic.name} size={24} color={ic.color} />
                    <View style={{ flex: 1 }}>
                      <T style={{ fontWeight: '600' }}>{i.name}</T>
                      <Row style={{ gap: 6, marginTop: 6 }}>
                        <StatBox n={i.sets} label={t('wlSets')} />
                        <StatBox n={i.timed ? (i.reps >= 120 ? Math.round(i.reps / 60) : i.reps) : i.reps} label={i.timed ? (i.reps >= 120 ? 'min' : t('wlSec')) : t('reps')} />
                        {i.loadKg ? <StatBox n={i.loadKg} label={t('wlKg')} /> : null}
                      </Row>
                    </View>
                    <Ionicons name={rtl ? 'chevron-back' : 'chevron-forward'} size={18} color={c.muted} />
                  </Pressable>
                );
              })}
            </View>
          ))}
          <ErrorBox error={startErr} />
          {!confirmedToday ? <Button testID="start-workout" icon="play" title={data.workout ? `${t('continueWorkout')} · ${doneCount}/${allItems.length}` : t('startWorkout')} onPress={() => start()} loading={busy} /> : <Button variant="secondary" icon="list" title={t('confirmed')} onPress={() => router.push(`/workout/${data.workout.id}`)} />}
          {!confirmedToday ? <Button testID="photo-log" variant="secondary" icon="camera-outline" title={t('logWithCamera')} onPress={() => start(true)} disabled={busy} /> : null}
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

function StatBox({ n, label }: { n: number; label: string }) {
  const { c } = useSession();
  return (
    <View style={{ minWidth: 58, paddingVertical: 4, paddingHorizontal: 8, borderRadius: 8, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface2, alignItems: 'center' }}>
      <T style={{ fontWeight: '800', fontSize: 16 }}>{n}</T>
      <T variant="small" style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.5 }}>{label}</T>
    </View>
  );
}
