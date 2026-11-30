import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { GymCoach, type CoachAction } from '../../components/GymCoach';
import { Bar, Bullets, Button, Card, Chips, ErrorBox, IconButton, Loading, NumberInput, Pill, Row, Screen, Stepper, T } from '../../components/ui';
import { VideoCard } from '../../components/VideoCard';
import { api, newKey } from '../../lib/api';
import { useSession } from '../../lib/session';
import { openVideo } from '../../lib/video';

export default function Workout() {
  const { id, photo, ex } = useLocalSearchParams<{ id: string; photo?: string; ex?: string }>();
  const { t, c } = useSession();
  const [w, setW] = useState<any>(null);
  const [lib, setLib] = useState<Record<string, any>>({});
  const [idx, setIdx] = useState(0);
  const [entry, setEntry] = useState<any>({ rpe: 7, pain: false });
  const [techniques, setTechniques] = useState<Record<string, string>>({});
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
  const [showList, setShowList] = useState(false);
  const [showHow, setShowHow] = useState(false);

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
    Promise.all([api<any>(`/workouts/${id}`), api<any[]>('/exercises')]).then(([data, lst]) => {
      if (!alive) return;
      setW(data);
      // Open on the exercise tapped in the daily plan, otherwise resume at the first one not yet logged.
      const all = data.plan.sections.flatMap((x: any) => x.items);
      const done = (exId: string) => data.exercises?.some((l: any) => l.exercise_id === exId && l.status !== 'replaced');
      const want = ex ? all.findIndex((i: any) => i.exerciseId === ex) : all.findIndex((i: any) => !done(i.exerciseId));
      if (want > 0) setIdx(want);
      setLib(Object.fromEntries(lst.map((e) => [e.id, e])));
    }, (e) => { if (alive) setError(e); });
    return () => { alive = false; };
  }, [id, ex]);
  useEffect(() => { if (rest <= 0) return; const h = setTimeout(() => setRest((r) => r - 1), 1000); return () => clearTimeout(h); }, [rest]);

  const items = useMemo(() => (w ? w.plan.sections.flatMap((s: any) => s.items.map((i: any) => ({ ...i, section: s.title }))) : []), [w]);
  const statusOf = (exId: string): string | undefined => w?.exercises?.find((l: any) => l.exercise_id === exId && l.status !== 'replaced')?.status;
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
  // Ratings are kept per exercise so moving between exercises never moves or resets one.
  const technique = (p && techniques[p.exerciseId]) || 'good';
  const setTechnique = (v: string) => setTechniques((m) => ({ ...m, [p.exerciseId]: v }));
  const prev = p ? w.previous[p.exerciseId] : null;

  async function logSet() {
    setBusy(true); setError(null);
    try {
      const body = { exerciseId: p.exerciseId, setNumber: nextSet, reps: p.timed ? 0 : entry.reps ?? p.reps, seconds: p.timed ? entry.reps ?? p.reps : undefined, loadKg: entry.loadKg ?? p.loadKg ?? null, rpe: entry.rpe, rir: entry.rir, pain: entry.pain };
      const s = await api(`/workouts/${id}/sets`, { method: 'PUT', body });
      setW((x: any) => ({ ...x, sets: [...x.sets.filter((y: any) => !(y.exercise_id === s.exercise_id && y.set_number === s.set_number)), s] }));
      setEntry({ rpe: entry.rpe, pain: false, loadKg: entry.loadKg });
      if (doneAfter < p.sets) setRest(restOverride ?? p.restSec); else await finishExercise('full');
    } catch (err) { setError(err); } finally { setBusy(false); }
  }
  // keepSaved: leaving an already-finished exercise (technique picker hidden) must not overwrite its saved rating or pain report.
  async function finishExercise(status: 'full' | 'partial' | 'skipped', keepSaved = false) {
    const saved = keepSaved ? w.exercises?.find((l: any) => l.exercise_id === p.exerciseId && l.status !== 'replaced') : undefined;
    const tech = saved?.technique ?? technique;
    const pain = logged.some((s: any) => s.pain) || entry.pain || !!saved?.pain_reported;
    await api(`/workouts/${id}/exercises/${p.exerciseId}`, { method: 'PUT', body: { status, technique: tech, painReported: pain } });
    setW((x: any) => ({ ...x, exercises: [...(x.exercises ?? []).filter((l: any) => l.exercise_id !== p.exerciseId), { exercise_id: p.exerciseId, status, technique: tech, pain_reported: pain }] }));
    setRest(0); setRestOverride(null); setEntry({ rpe: 7, pain: false }); setShowHow(false);
    const open = (k: number) => k !== idx && !statusOf(items[k].exerciseId);
    const after = items.findIndex((_: any, k: number) => k > idx && open(k));
    const any = after >= 0 ? after : items.findIndex((_: any, k: number) => open(k));
    if (any >= 0) setIdx(any); else setConfirming(true);
  }
  async function doneAsPlanned() {
    setBusy(true); setError(null);
    try {
      const saved: any[] = [];
      for (let n = 1; n <= p.sets; n++) {
        if (usedSets.has(n)) continue;
        // The on-screen value (possibly a one-set coach adjustment) applies to the current set; the rest follow the plan.
        const v = n === nextSet ? entry.reps ?? p.reps : p.reps;
        saved.push(await api(`/workouts/${id}/sets`, { method: 'PUT', body: { exerciseId: p.exerciseId, setNumber: n, reps: p.timed ? 0 : v, seconds: p.timed ? v : undefined, loadKg: entry.loadKg ?? p.loadKg ?? null, rpe: entry.rpe, pain: n === nextSet && entry.pain } }));
      }
      setW((x: any) => ({ ...x, sets: [...x.sets.filter((y: any) => !saved.some((s) => s.exercise_id === y.exercise_id && s.set_number === y.set_number)), ...saved] }));
      await finishExercise('full');
    } catch (err) { setError(err); } finally { setBusy(false); }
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
    try {
      // Finishing early mid-exercise: save the on-screen technique and pain for the partly logged exercise first.
      if (w.status !== 'confirmed' && p && logged.length && !statusOf(p.exerciseId)) await api(`/workouts/${id}/exercises/${p.exerciseId}`, { method: 'PUT', body: { status: logged.length >= p.sets ? 'full' : 'partial', technique, painReported: logged.some((s: any) => s.pain) || entry.pain } });
      setResult(await api(`/workouts/${id}/confirm`, { body: { idempotencyKey: confirmKey } })); } catch (err) { setError(err); } finally { setBusy(false); }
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
      <Card style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
        <View style={{ alignItems: 'center' }}><T variant="h2">{items.filter((i: any) => w.sets.some((s: any) => s.exercise_id === i.exerciseId)).length}/{items.length}</T><T variant="small">{t('exercisesList')}</T></View>
        <View style={{ alignItems: 'center' }}><T variant="h2">{w.sets.length}</T><T variant="small">{t('wlSets')}</T></View>
        <View style={{ alignItems: 'center' }}><T variant="h2">{Math.round(w.sets.reduce((a: number, s: any) => a + (Number(s.load_kg) || 0) * (s.reps || 0), 0))}</T><T variant="small">kg</T></View>
      </Card>
      <Card style={{ padding: 8, gap: 0 }}>
        {items.map((i: any) => {
          const ss = w.sets.filter((s: any) => s.exercise_id === i.exerciseId).sort((a: any, b: any) => a.set_number - b.set_number);
          const st = statusOf(i.exerciseId) ?? (ss.length ? 'partial' : undefined);
          const ic = st === 'full' || (ss.length >= i.sets) ? { name: 'checkmark-circle' as const, color: c.success } : ss.length ? { name: 'ellipse-outline' as const, color: c.warn } : { name: 'remove-circle-outline' as const, color: c.muted };
          return (
            <View key={i.exerciseId} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10 }}>
              <Ionicons name={ic.name} size={22} color={ic.color} />
              <View style={{ flex: 1 }}>
                <T style={{ fontWeight: '600' }}>{lib[i.exerciseId]?.name ?? i.exerciseId}</T>
                <T variant="small">{ss.length ? ss.map((s: any) => `${s.seconds ?? s.reps}${s.seconds ? 's' : ''}${s.load_kg ? ` × ${Number(s.load_kg)} kg` : ''}${s.pain ? ' ⚠' : ''}`).join('  ·  ') + (ss.every((s: any) => !s.seconds && !Number(s.load_kg)) ? ` ${t('reps').toLowerCase()}` : '') : st === 'skipped' ? t('wlSkipped') : t('wlPending')}</T>
              </View>
            </View>
          );
        })}
      </Card>
      <ErrorBox error={error} />
      <Button testID="confirm-workout" title={t('confirm')} onPress={confirm} loading={busy} disabled={w.status === 'confirmed' && !w.confirm_result} />
      <Button variant="secondary" title={t('back')} onPress={() => setConfirming(false)} />
    </Screen>
  );

  const doneExercises = items.filter((i: any) => statusOf(i.exerciseId)).length;
  const fmt = (n: number, timed: boolean) => (timed ? (n >= 120 ? `${Math.round(n / 60)} min` : `${n}s`) : `${n}`);
  const target = `${fmt(p.reps, !!p.timed)}${p.timed ? '' : ` ${t('reps').toLowerCase()}`}${p.loadKg ? ` · ${p.loadKg} kg` : ''}`;
  const rows = Array.from({ length: Math.max(p.sets, logged.length) }, (_, k) => k + 1);
  const allSetsDone = doneAfter > p.sets;
  const entryInvalid = Number.isNaN(entry.reps) || Number.isNaN(entry.loadKg);
  const EFFORT = [{ value: '5', label: t('effortEasy') }, { value: '7', label: t('effortGood') }, { value: '9', label: t('effortHard') }, { value: '10', label: t('wlMax') }];
  const loaded = !p.timed && (!!p.loadKg || !!e?.equipment?.some((q: string) => q !== 'bodyweight'));
  const icon = (st?: string) => (st === 'full' ? { name: 'checkmark-circle' as const, color: c.success } : st === 'partial' ? { name: 'ellipse-outline' as const, color: c.warn } : st === 'skipped' ? { name: 'remove-circle-outline' as const, color: c.muted } : { name: 'ellipse-outline' as const, color: c.border });

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <IconButton icon="chevron-back" label={t('back')} onPress={() => router.back()} />
        <Pressable testID="open-overview" accessibilityRole="button" accessibilityLabel={t('exercisesList')} onPress={() => setShowList((v) => !v)} style={{ flex: 1, alignItems: 'center' }}>
          <T variant="label">{p.section}</T>
          <Row style={{ gap: 4 }}><T variant="h3">{t('wlExercise')} {idx + 1} {t('wlOf')} {items.length}</T><Ionicons name={showList ? 'chevron-up' : 'chevron-down'} size={16} color={c.muted} /></Row>
        </Pressable>
        <Row style={{ gap: 6 }}>
          <IconButton testID="open-photo-log" icon="camera-outline" label={t('logWithCamera')} onPress={() => setPhotoMode(true)} />
          <IconButton testID="open-coach" icon="chatbubble-ellipses-outline" label={t('askZak')} active={coachOpen} onPress={() => setCoachOpen((o) => !o)} />
        </Row>
      </Row>
      <Bar pct={items.length ? (doneExercises / items.length) * 100 : 0} color={c.success} />

      {showList ? (
        <Card style={{ padding: 8, gap: 0 }}>
          {items.map((i: any, k: number) => {
            const ic = icon(statusOf(i.exerciseId));
            return (
              <Pressable key={i.exerciseId} accessibilityRole="button" accessibilityLabel={lib[i.exerciseId]?.name ?? i.exerciseId} onPress={() => { setIdx(k); setShowList(false); setRest(0); setRestOverride(null); setEntry({ rpe: 7, pain: false }); setShowHow(false); }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 10, backgroundColor: k === idx ? c.surface2 : 'transparent' }}>
                <Ionicons name={ic.name} size={20} color={ic.color} />
                <T style={{ flex: 1, fontWeight: k === idx ? '700' : '400' }}>{lib[i.exerciseId]?.name ?? i.exerciseId}</T>
                <T variant="small">{i.sets} × {fmt(i.reps, !!i.timed)}</T>
              </Pressable>
            );
          })}
        </Card>
      ) : null}

      <View style={{ gap: 6 }}>
        <T variant="h1" accessibilityRole="header">{e?.name ?? p.exerciseId}</T>
        <Row style={{ flexWrap: 'wrap' }}>
          <Pill text={`${p.sets} × ${target}`} />
          <Pill text={`${t('rest')} ${restOverride ?? p.restSec}s`} color={c.muted} />
          <Pill text={`${t('tempo')} ${p.tempo}`} color={c.muted} />
        </Row>
        {prev ? <T variant="small">{t('previous')}: {prev.reps} {t('reps').toLowerCase()}{prev.load_kg ? ` · ${Number(prev.load_kg)} kg` : ''}</T> : null}
        {p.loadGuidance ? <T variant="small">{p.loadGuidance}</T> : null}
      </View>

      {coachOpen ? <GymCoach workoutId={id} exerciseId={p.exerciseId} onAction={onCoachAction} /> : null}

      <Card style={{ gap: 0, paddingVertical: 8 }}>
        {rows.map((n) => {
          const st = logged.find((x: any) => x.set_number === n);
          const now = !st && n === nextSet && !allSetsDone;
          return (
            <View key={n} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 8, borderRadius: 10, backgroundColor: now ? c.accent + '1A' : 'transparent' }}>
              {st ? <Ionicons name="checkmark-circle" size={26} color={c.success} /> : (
                <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: now ? c.accent : c.border, alignItems: 'center', justifyContent: 'center' }}><T variant="small" color={now ? c.accent : c.muted}>{n}</T></View>
              )}
              <T style={{ flex: 1, fontWeight: now ? '700' : '400' }} color={st ? c.text : now ? c.text : c.muted}>
                {st ? `${fmt(st.seconds ?? st.reps, !!st.seconds)}${st.seconds ? '' : ` ${t('reps').toLowerCase()}`}${st.load_kg ? ` · ${Number(st.load_kg)} kg` : ''}` : target}
              </T>
              {st?.pain ? <Ionicons name="warning" size={18} color={c.warn} /> : null}
              {now ? <T variant="label" color={c.accent}>{t('wlNow')}</T> : null}
            </View>
          );
        })}
      </Card>

      {rest > 0 ? (
        <Card style={{ alignItems: 'center' }}>
          <T variant="label">{t('rest')}</T>
          <T variant="h1" style={{ fontSize: 56 }}>{rest}s</T>
          <Row style={{ alignSelf: 'stretch' }}>
            <Button variant="secondary" title={t('addRest')} onPress={() => setRest((r) => r + 30)} style={{ flex: 1 }} />
            <Button title={t('skipRest')} onPress={() => setRest(0)} style={{ flex: 1 }} />
          </Row>
        </Card>
      ) : allSetsDone ? (
        <Button testID="log-set" icon="arrow-forward" title={t('next')} onPress={() => finishExercise('full', true)} />
      ) : (
        <Card style={{ gap: 14 }}>
          <Row style={{ alignItems: 'flex-start' }}>
            <Stepper testID="set-reps" label={p.timed ? t('seconds') : t('reps')} value={entry.reps ?? p.reps} step={p.timed ? 5 : 1} onChange={(v) => setEntry({ ...entry, reps: v })} />
            {loaded ? <Stepper testID="set-load" label="kg" value={entry.loadKg ?? p.loadKg ?? 0} step={2.5} onChange={(v) => setEntry({ ...entry, loadKg: v })} /> : null}
          </Row>
          <Chips label={t('effortQ')} options={EFFORT} value={String([5, 7, 9, 10].reduce((a, b) => (Math.abs(b - entry.rpe) < Math.abs(a - entry.rpe) ? b : a)))} onChange={(v: string) => setEntry({ ...entry, rpe: Number(v) })} />
          <Row style={{ flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <Chips multi options={[{ value: 'pain', label: t('painDuring') }]} value={entry.pain ? ['pain'] : []} onChange={(v: string[]) => setEntry({ ...entry, pain: v.includes('pain') })} />
          </Row>
          <Chips label={t('technique')} options={[{ value: 'good', label: t('good') }, { value: 'fair', label: t('fair') }, { value: 'poor', label: t('poor') }]} value={technique} onChange={setTechnique} />
          <ErrorBox error={error} />
          <Button testID="log-set" icon="checkmark" title={`${t('completeSet')} ${Math.min(doneAfter, p.sets)}/${p.sets}`} onPress={logSet} loading={busy} disabled={entryInvalid} />
          {p.sets - logged.length > 1 ? <Button testID="done-as-planned" variant="secondary" icon="checkmark-done" title={`${t('doneAsPlanned')} (${p.sets - logged.length} ${t('wlSets')})`} onPress={doneAsPlanned} disabled={busy || entryInvalid} /> : null}
        </Card>
      )}

      <Pressable testID="toggle-howto" accessibilityRole="button" accessibilityLabel={t('howTo')} onPress={() => setShowHow((v) => !v)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface }}>
        <Ionicons name="play-circle-outline" size={24} color={c.accent} />
        <T style={{ flex: 1, fontWeight: '600' }}>{t('howTo')}</T>
        <Ionicons name={showHow ? 'chevron-up' : 'chevron-down'} size={18} color={c.muted} />
      </Pressable>
      {showHow && e ? (
        <>
          <VideoCard exercise={e} caption={e.primary.join(', ').replace(/_/g, ' ')} />
          <Card><T variant="label">{t('instructions')}</T><Bullets items={e.technique} /><T variant="small">{t('breathing')}: {e.breathing}</T><T variant="small">{t('mistakes')}: {e.mistakes.join('; ')}</T><T variant="small" color={c.warn}>{e.safety}</T></Card>
        </>
      ) : null}

      <Row>
        <Button variant="ghost" icon="swap-horizontal" title={t('replace')} onPress={replace} style={{ flex: 1, paddingHorizontal: 8 }} />
        <Button variant="ghost" icon="play-skip-forward" title={t('skipExercise')} onPress={() => finishExercise(logged.length ? 'partial' : 'skipped')} style={{ flex: 1, paddingHorizontal: 8 }} />
      </Row>
      <Button testID="finish-workout" variant="secondary" icon="flag-outline" title={t('finishWorkout')} onPress={() => setConfirming(true)} />
    </Screen>
  );
}
