import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { Bullets, Button, Card, Chips, ErrorBox, Loading, NumberInput, Pill, Row, Scale, Screen, T } from '../../components/ui';
import { api, newKey } from '../../lib/api';
import { useSession } from '../../lib/session';

export default function Workout() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, c } = useSession();
  const [w, setW] = useState<any>(null);
  const [lib, setLib] = useState<Record<string, any>>({});
  const [idx, setIdx] = useState(0);
  const [entry, setEntry] = useState<any>({ rpe: 7, pain: false });
  const [technique, setTechnique] = useState<string>('good');
  const [rest, setRest] = useState(0);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [confirmKey] = useState(newKey);

  async function load() {
    try {
      const data = await api(`/workouts/${id}`);
      setW(data);
      const ex = await api<any[]>('/exercises');
      setLib(Object.fromEntries(ex.map((e) => [e.id, e])));
    } catch (e) { setError(e); }
  }
  useEffect(() => {
    let alive = true;
    Promise.all([api(`/workouts/${id}`), api<any[]>('/exercises')]).then(([data, ex]) => {
      if (!alive) return;
      setW(data);
      setLib(Object.fromEntries(ex.map((e) => [e.id, e])));
    }, (e) => { if (alive) setError(e); });
    return () => { alive = false; };
  }, [id]);
  useEffect(() => { if (rest <= 0) return; const h = setTimeout(() => setRest((r) => r - 1), 1000); return () => clearTimeout(h); }, [rest]);

  const items = useMemo(() => (w ? w.plan.sections.flatMap((s: any) => s.items.map((i: any) => ({ ...i, section: s.title }))) : []), [w]);
  if (!w && !error) return <Loading />;
  if (!w) return <Screen><ErrorBox error={error} onRetry={load} /></Screen>;
  const p = items[idx];
  const e = p ? lib[p.exerciseId] : null;
  const logged = w.sets.filter((s: any) => s.exercise_id === p?.exerciseId);
  const nextSet = logged.length + 1;
  const prev = p ? w.previous[p.exerciseId] : null;

  async function logSet() {
    setBusy(true); setError(null);
    try {
      const body = { exerciseId: p.exerciseId, setNumber: nextSet, reps: p.timed ? 0 : entry.reps ?? p.reps, seconds: p.timed ? entry.reps ?? p.reps : undefined, loadKg: entry.loadKg ?? p.loadKg ?? null, rpe: entry.rpe, rir: entry.rir, pain: entry.pain };
      const s = await api(`/workouts/${id}/sets`, { method: 'PUT', body });
      setW((x: any) => ({ ...x, sets: [...x.sets.filter((y: any) => !(y.exercise_id === s.exercise_id && y.set_number === s.set_number)), s] }));
      if (entry.pain) await api(`/workouts/${id}/exercises/${p.exerciseId}`, { method: 'PUT', body: { status: nextSet >= p.sets ? 'full' : 'partial', technique, painReported: true } });
      setEntry({ rpe: entry.rpe, pain: false, loadKg: entry.loadKg });
      if (nextSet < p.sets) setRest(p.restSec); else await finishExercise('full');
    } catch (err) { setError(err); } finally { setBusy(false); }
  }
  async function finishExercise(status: 'full' | 'partial' | 'skipped') {
    await api(`/workouts/${id}/exercises/${p.exerciseId}`, { method: 'PUT', body: { status, technique, painReported: logged.some((s: any) => s.pain) || entry.pain } });
    setTechnique('good'); setRest(0); setEntry({ rpe: 7, pain: false });
    if (idx < items.length - 1) setIdx(idx + 1); else setConfirming(true);
  }
  async function replace() {
    try {
      const sub = await api(`/workouts/${id}/substitute/${p.exerciseId}`);
      await api(`/workouts/${id}/exercises/${p.exerciseId}`, { method: 'PUT', body: { status: 'replaced', replacedWith: sub.id } });
      setW((x: any) => ({ ...x, plan: { ...x.plan, sections: x.plan.sections.map((s: any) => ({ ...s, items: s.items.map((i: any) => (i.exerciseId === p.exerciseId ? { ...i, exerciseId: sub.id, loadKg: null, loadGuidance: 'Replacement — choose a load that leaves 2–3 reps in reserve.' } : i)) })) } }));
    } catch (err) { setError(err); }
  }
  async function confirm() {
    setBusy(true); setError(null);
    try { setResult(await api(`/workouts/${id}/confirm`, { body: { idempotencyKey: confirmKey } })); } catch (err) { setError(err); } finally { setBusy(false); }
  }

  if (result) return (
    <Screen>
      <T variant="h1">{t('confirmed')}</T>
      <Card><T variant="h3">{result.setsLogged} sets · {result.volumeKg} kg · {result.exercisesFull}/{result.exercisesTotal}</T></Card>
      <Card><T variant="h3">{t('whatChanged')}</T><Bullets items={result.adjustments.map((a: any) => a.reason)} /></Card>
      <Button title={t('continue')} onPress={() => router.replace('/today')} />
    </Screen>
  );

  if (confirming || w.status === 'confirmed') return (
    <Screen>
      <T variant="h1">{t('confirmTitle')}</T>
      <T>{t('confirmBody')}</T>
      {items.map((i: any) => {
        const ss = w.sets.filter((s: any) => s.exercise_id === i.exerciseId).sort((a: any, b: any) => a.set_number - b.set_number);
        return <Card key={i.exerciseId} style={{ padding: 12 }}><T variant="h3">{lib[i.exerciseId]?.name ?? i.exerciseId}</T><T variant="small">{ss.length ? ss.map((s: any) => `${s.seconds ?? s.reps}${s.seconds ? 's' : ''}${s.load_kg ? `×${Number(s.load_kg)}kg` : ''}${s.pain ? ' ⚠' : ''}`).join(' · ') : '—'}</T></Card>;
      })}
      <ErrorBox error={error} />
      <Button testID="confirm-workout" title={t('confirm')} onPress={confirm} loading={busy} disabled={w.status === 'confirmed' && !w.confirm_result} />
      <Button variant="secondary" title={t('back')} onPress={() => setConfirming(false)} />
    </Screen>
  );

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="label">{p.section} · {idx + 1}/{items.length}</T>
        <Button variant="ghost" title="✕" onPress={() => router.back()} style={{ minHeight: 40 }} />
      </Row>
      <T variant="h1" accessibilityRole="header">{e?.name ?? p.exerciseId}</T>
      <View style={{ height: 180, borderRadius: 16, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}>
        <T variant="small">{e?.videoUrl ? '▶' : t('videoUnavailable')}</T>
        {e ? <T variant="small">{e.primary.join(', ').replace(/_/g, ' ')}</T> : null}
      </View>
      <Card>
        <Row style={{ flexWrap: 'wrap' }}>
          <Pill text={`${p.sets} × ${p.timed && p.reps >= 120 ? `${Math.round(p.reps / 60)} min` : `${p.reps}${p.timed ? 's' : ''}`}`} />
          {p.loadKg ? <Pill text={`${p.loadKg} kg`} /> : null}
          <Pill text={`${t('tempo')} ${p.tempo}`} color={c.muted} />
          <Pill text={`${t('rest')} ${p.restSec}s`} color={c.muted} />
          <Pill text={p.intensity} color={c.muted} />
        </Row>
        <T variant="small">{p.loadGuidance}</T>
        {prev ? <T variant="small">{t('previous')}: {prev.reps} reps{prev.load_kg ? ` @ ${Number(prev.load_kg)} kg` : ''}</T> : null}
        {e ? <><T variant="label">{t('instructions')}</T><Bullets items={e.technique} /><T variant="small">{t('breathing')}: {e.breathing}</T><T variant="small">{t('mistakes')}: {e.mistakes.join('; ')}</T><T variant="small" color={c.warn}>{e.safety}</T></> : null}
      </Card>
      {rest > 0 ? (
        <Card style={{ alignItems: 'center' }}><T variant="label">{t('rest')}</T><T variant="h1" style={{ fontSize: 48 }}>{rest}s</T><Button variant="secondary" title={t('skipRest')} onPress={() => setRest(0)} /></Card>
      ) : (
        <Card>
          <T variant="h3">{t('set')} {Math.min(nextSet, p.sets)}/{p.sets}</T>
          <NumberInput testID="set-reps" label={p.timed ? t('seconds') : t('reps')} value={entry.reps ?? p.reps} onChange={(v) => setEntry({ ...entry, reps: v })} />
          {!p.timed ? <NumberInput testID="set-load" label={t('load')} value={entry.loadKg ?? p.loadKg ?? undefined} onChange={(v) => setEntry({ ...entry, loadKg: v })} /> : null}
          <Scale label={t('rpe')} value={entry.rpe} onChange={(v) => setEntry({ ...entry, rpe: v })} />
          <Chips multi options={[{ value: 'pain', label: t('painDuring') }]} value={entry.pain ? ['pain'] : []} onChange={(v: string[]) => setEntry({ ...entry, pain: v.includes('pain') })} />
          <Chips label={t('technique')} options={[{ value: 'good', label: t('good') }, { value: 'fair', label: t('fair') }, { value: 'poor', label: t('poor') }]} value={technique} onChange={setTechnique} />
          <ErrorBox error={error} />
          <Button testID="log-set" title={nextSet > p.sets ? t('next') : t('logSet')} onPress={nextSet > p.sets ? () => finishExercise('full') : logSet} loading={busy} />
        </Card>
      )}
      <Row>
        <Button variant="secondary" title={t('replace')} onPress={replace} style={{ flex: 1 }} />
        <Button variant="secondary" title={t('skipExercise')} onPress={() => finishExercise(logged.length ? 'partial' : 'skipped')} style={{ flex: 1 }} />
      </Row>
      <Button variant="ghost" title={t('finishWorkout')} onPress={() => setConfirming(true)} />
    </Screen>
  );
}
