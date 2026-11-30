import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Image, View } from 'react-native';
import { GymCoach, type CoachAction } from '../../components/GymCoach';
import { Bullets, Button, Card, Chips, ErrorBox, Loading, NumberInput, Pill, Row, Scale, Screen, T } from '../../components/ui';
import { VideoCard } from '../../components/VideoCard';
import { api, newKey } from '../../lib/api';
import { useSession } from '../../lib/session';
import { openVideo } from '../../lib/video';

export default function Workout() {
  const { id, photo } = useLocalSearchParams<{ id: string; photo?: string }>();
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
  const [photoMode, setPhotoMode] = useState(photo === '1');
  const [reading, setReading] = useState<any>(null);
  const [review, setReview] = useState<any[] | null>(null);
  const [coachOpen, setCoachOpen] = useState(false);
  const [restOverride, setRestOverride] = useState<number | null>(null);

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
  // Photo reviews can leave gaps (e.g. only set 2 saved), so pick the first unused set number rather than count + 1.
  const usedSets = new Set(logged.map((s: any) => s.set_number));
  let nextSet = 1;
  while (usedSets.has(nextSet)) nextSet++;
  const doneAfter = logged.length + 1;
  const prev = p ? w.previous[p.exerciseId] : null;

  async function logSet() {
    setBusy(true); setError(null);
    try {
      const body = { exerciseId: p.exerciseId, setNumber: nextSet, reps: p.timed ? 0 : entry.reps ?? p.reps, seconds: p.timed ? entry.reps ?? p.reps : undefined, loadKg: entry.loadKg ?? p.loadKg ?? null, rpe: entry.rpe, rir: entry.rir, pain: entry.pain };
      const s = await api(`/workouts/${id}/sets`, { method: 'PUT', body });
      setW((x: any) => ({ ...x, sets: [...x.sets.filter((y: any) => !(y.exercise_id === s.exercise_id && y.set_number === s.set_number)), s] }));
      if (entry.pain) await api(`/workouts/${id}/exercises/${p.exerciseId}`, { method: 'PUT', body: { status: doneAfter >= p.sets ? 'full' : 'partial', technique, painReported: true } });
      setEntry({ rpe: entry.rpe, pain: false, loadKg: entry.loadKg });
      if (doneAfter < p.sets) setRest(restOverride ?? p.restSec); else await finishExercise('full');
    } catch (err) { setError(err); } finally { setBusy(false); }
  }
  async function finishExercise(status: 'full' | 'partial' | 'skipped') {
    await api(`/workouts/${id}/exercises/${p.exerciseId}`, { method: 'PUT', body: { status, technique, painReported: logged.some((s: any) => s.pain) || entry.pain } });
    setTechnique('good'); setRest(0); setRestOverride(null); setEntry({ rpe: 7, pain: false });
    if (idx < items.length - 1) setIdx(idx + 1); else setConfirming(true);
  }
  async function swapTo(exerciseId: string) {
    await api(`/workouts/${id}/exercises/${p.exerciseId}`, { method: 'PUT', body: { status: 'replaced', replacedWith: exerciseId } });
    setW(await api(`/workouts/${id}`));
    setEntry({ rpe: 7, pain: false }); setRestOverride(null);
  }
  async function replace() {
    try { await swapTo((await api(`/workouts/${id}/substitute/${p.exerciseId}`)).id); } catch (err) { setError(err); }
  }
  async function onCoachAction(a: CoachAction) {
    setError(null);
    try {
      if (a.type === 'swap') await swapTo(a.exerciseId);
      else if (a.type === 'adjust') {
        setEntry((x: any) => ({ ...x, ...(a.loadKg !== undefined ? { loadKg: a.loadKg } : {}), ...(a.reps !== undefined ? { reps: a.reps } : {}) }));
        if (a.restSec) setRestOverride(a.restSec);
      } else if (a.type === 'skip') await finishExercise(logged.length ? 'partial' : 'skipped');
      else if (a.type === 'next') await finishExercise(logged.length >= p.sets ? 'full' : 'partial');
      else if (a.type === 'stop') setConfirming(true);
      else if (a.type === 'video' && e) await openVideo(e);
    } catch (err) { setError(err); }
  }
  async function confirm() {
    setBusy(true); setError(null);
    try { setResult(await api(`/workouts/${id}/confirm`, { body: { idempotencyKey: confirmKey } })); } catch (err) { setError(err); } finally { setBusy(false); }
  }

  async function capture(source: 'camera' | 'library') {
    setError(null);
    try {
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) throw new Error('camera_permission_denied');
      }
      const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.5, base64: true };
      const r = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
      if (r.canceled || !r.assets?.[0]?.base64) return;
      const a = r.assets[0];
      setBusy(true);
      const out = await api(`/workouts/${id}/photo`, { body: { imageBase64: a.base64, mimeType: a.mimeType && ['image/png', 'image/webp', 'image/heic'].includes(a.mimeType) ? a.mimeType : 'image/jpeg' } });
      setReading({ ...out, uri: a.uri });
      setReview(out.entries.map((e: any) => ({ ...e, done: true })));
    } catch (err) { setError(err); } finally { setBusy(false); }
  }
  async function saveReview() {
    if (!review) return;
    setBusy(true); setError(null);
    try {
      const entries = review.map((e) => ({
        exerciseId: e.exerciseId, done: e.done, rpe: e.rpe, pain: e.pain,
        sets: e.sets.map((st: any) => ({ reps: st.reps !== undefined ? Math.round(st.reps) : undefined, seconds: st.seconds !== undefined ? Math.round(st.seconds) : undefined, loadKg: st.loadKg ?? null })),
      }));
      await api(`/workouts/${id}/photo-log`, { method: 'PUT', body: { entries } });
      setW(await api(`/workouts/${id}`));
      setReview(null); setReading(null); setPhotoMode(false); setConfirming(true);
    } catch (err) { setError(err); } finally { setBusy(false); }
  }
  const editSet = (ei: number, si: number, patch: any) => setReview((r) => r!.map((e, i) => (i === ei ? { ...e, sets: e.sets.map((s: any, j: number) => (j === si ? { ...s, ...patch } : s)) } : e)));

  if (result) return (
    <Screen>
      <T variant="h1">{t('confirmed')}</T>
      <Card><T variant="h3">{result.setsLogged} sets · {result.volumeKg} kg · {result.exercisesFull}/{result.exercisesTotal}</T></Card>
      <Card><T variant="h3">{t('whatChanged')}</T><Bullets items={result.adjustments.map((a: any) => a.reason)} /></Card>
      <Button title={t('continue')} onPress={() => router.replace('/today')} />
    </Screen>
  );

  if (review && reading) return (
    <Screen>
      <T variant="h1">{t('photoReview')}</T>
      <Image source={{ uri: reading.uri }} style={{ width: '100%', height: 200, borderRadius: 16 }} resizeMode="cover" accessibilityLabel={t('photoTitle')} />
      <Row><Pill text={`${t('photoConfidence')}: ${reading.confidence}`} color={reading.confidence === 'high' ? c.success : c.warn} /></Row>
      {reading.notes.map((n: string, i: number) => <T key={i} variant="small" color={c.warn}>{n}</T>)}
      <T variant="small">{t('photoPartialHint')}</T>
      {review.map((e, ei) => {
        const timed = items.find((i: any) => i.exerciseId === e.exerciseId)?.timed;
        return (
          <Card key={e.exerciseId} style={{ padding: 12, opacity: e.done ? 1 : 0.6 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T variant="h3" style={{ flex: 1 }}>{lib[e.exerciseId]?.name ?? e.exerciseId}</T>
              <Chips multi options={[{ value: 'done', label: t('didExercise') }]} value={e.done ? ['done'] : []} onChange={(v: string[]) => setReview((r) => r!.map((x, i) => (i === ei ? { ...x, done: v.includes('done') } : x)))} />
            </Row>
            {e.done ? e.sets.map((st: any, si: number) => (
              <Row key={si} style={{ alignItems: 'flex-end' }}>
                <T variant="small" style={{ width: 44 }}>{t('set')} {si + 1}</T>
                <View style={{ flex: 1 }}><NumberInput label={timed ? t('seconds') : t('reps')} value={timed ? st.seconds : st.reps} onChange={(v) => editSet(ei, si, timed ? { seconds: v ?? 0 } : { reps: v ?? 0 })} /></View>
                {!timed ? <View style={{ flex: 1 }}><NumberInput label={t('load')} value={st.loadKg ?? undefined} onChange={(v) => editSet(ei, si, { loadKg: v ?? null })} /></View> : null}
              </Row>
            )) : null}
            {e.done ? (
              <Row style={{ flexWrap: 'wrap' }}>
                <Chips options={[{ value: '6', label: t('effortEasy') }, { value: '8', label: t('effortHard') }, { value: '10', label: t('effortMax') }]} value={e.rpe ? String(e.rpe) : ''} onChange={(v: string) => setReview((r) => r!.map((x, i) => (i === ei ? { ...x, rpe: Number(v) } : x)))} />
                <Chips multi options={[{ value: 'pain', label: t('hadPain') }]} value={e.pain ? ['pain'] : []} onChange={(v: string[]) => setReview((r) => r!.map((x, i) => (i === ei ? { ...x, pain: v.includes('pain') } : x)))} />
              </Row>
            ) : null}
          </Card>
        );
      })}
      <ErrorBox error={error} />
      <Button testID="save-photo-log" title={t('saveToLog')} onPress={saveReview} loading={busy} />
      <Button variant="secondary" title={t('back')} onPress={() => { setReview(null); setReading(null); }} />
    </Screen>
  );

  if (photoMode && w.status !== 'confirmed') return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="h1">{t('photoTitle')}</T>
        <Button variant="ghost" title="✕" onPress={() => setPhotoMode(false)} style={{ minHeight: 40 }} />
      </Row>
      <T>{t('photoHint')}</T>
      <ErrorBox error={error} />
      <Button testID="photo-camera" title={`📷 ${t('logWithCamera')}`} onPress={() => capture('camera')} loading={busy} />
      <Button testID="photo-library" variant="secondary" title={t('choosePhoto')} onPress={() => capture('library')} disabled={busy} />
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
      <Row>
        <Button testID="open-photo-log" variant="secondary" title={`📷 ${t('logWithCamera')}`} onPress={() => setPhotoMode(true)} style={{ minHeight: 44, flex: 1 }} />
        <Button testID="open-coach" variant={coachOpen ? 'primary' : 'secondary'} title={`💬 ${t('askZak')}`} onPress={() => setCoachOpen((o) => !o)} style={{ minHeight: 44, flex: 1 }} />
      </Row>
      <T variant="h1" accessibilityRole="header">{e?.name ?? p.exerciseId}</T>
      {coachOpen ? <GymCoach workoutId={id} exerciseId={p.exerciseId} onAction={onCoachAction} /> : null}
      {e ? <VideoCard exercise={e} caption={e.primary.join(', ').replace(/_/g, ' ')} /> : null}
      <Card>
        <Row style={{ flexWrap: 'wrap' }}>
          <Pill text={`${p.sets} × ${p.timed && p.reps >= 120 ? `${Math.round(p.reps / 60)} min` : `${p.reps}${p.timed ? 's' : ''}`}`} />
          {p.loadKg ? <Pill text={`${p.loadKg} kg`} /> : null}
          <Pill text={`${t('tempo')} ${p.tempo}`} color={c.muted} />
          <Pill text={`${t('rest')} ${restOverride ?? p.restSec}s`} color={c.muted} />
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
          <T variant="h3">{t('set')} {Math.min(doneAfter, p.sets)}/{p.sets}</T>
          <NumberInput testID="set-reps" label={p.timed ? t('seconds') : t('reps')} value={entry.reps ?? p.reps} onChange={(v) => setEntry({ ...entry, reps: v })} />
          {!p.timed ? <NumberInput testID="set-load" label={t('load')} value={entry.loadKg ?? p.loadKg ?? undefined} onChange={(v) => setEntry({ ...entry, loadKg: v })} /> : null}
          <Scale label={t('rpe')} value={entry.rpe} onChange={(v) => setEntry({ ...entry, rpe: v })} />
          <Chips multi options={[{ value: 'pain', label: t('painDuring') }]} value={entry.pain ? ['pain'] : []} onChange={(v: string[]) => setEntry({ ...entry, pain: v.includes('pain') })} />
          <Chips label={t('technique')} options={[{ value: 'good', label: t('good') }, { value: 'fair', label: t('fair') }, { value: 'poor', label: t('poor') }]} value={technique} onChange={setTechnique} />
          <ErrorBox error={error} />
          <Button testID="log-set" title={doneAfter > p.sets ? t('next') : t('logSet')} onPress={doneAfter > p.sets ? () => finishExercise('full') : logSet} loading={busy} />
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
