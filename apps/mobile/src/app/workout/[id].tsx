import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Image, Pressable, TextInput, View } from 'react-native';
import { GymCoach, type CoachAction } from '../../components/GymCoach';
import { Bar, Bullets, Button, Card, Chips, ErrorBox, IconButton, Loading, NumberInput, Pill, Row, Screen, T } from '../../components/ui';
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
  const [drafts, setDrafts] = useState<Record<string, { reps?: string; kg?: string }>>({});
  const [extra, setExtra] = useState<Record<string, number>>({});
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
  // Ratings are kept per exercise so moving between exercises never moves or resets one.
  const savedLog = p ? w.exercises?.find((l: any) => l.exercise_id === p.exerciseId && l.status !== 'replaced') : undefined;
  const technique = (p && techniques[p.exerciseId]) || savedLog?.technique || 'good';
  const setTechnique = (v: string) => setTechniques((m) => ({ ...m, [p.exerciseId]: v }));
  const prev = p ? w.previous[p.exerciseId] : null;
  const loaded = !!p && !p.timed && (!!p.loadKg || !!e?.equipment?.some((q: string) => q !== 'bodyweight'));
  const totalRows = p ? Math.max(p.sets + (extra[p.exerciseId] ?? 0), logged.reduce((m: number, s: any) => Math.max(m, s.set_number), 0)) : 0;
  const rows = Array.from({ length: totalRows }, (_, k) => k + 1);
  const nextSet = rows.find((n) => !usedSets.has(n));
  const lastKg = [...logged].sort((a: any, b: any) => b.set_number - a.set_number).find((s: any) => s.load_kg != null)?.load_kg;
  const dkey = (n: number) => `${p?.exerciseId}:${n}`;
  const cell = (n: number, f: 'reps' | 'kg') => {
    const d = drafts[dkey(n)]?.[f];
    if (d !== undefined) return d;
    const st = logged.find((x: any) => x.set_number === n);
    // A coach adjustment (held in entry) applies to the next set only.
    const adj = !st && n === nextSet;
    if (f === 'reps') return String(st ? st.seconds ?? st.reps : adj && entry.reps != null ? entry.reps : p.reps);
    const kg = st ? st.load_kg : adj && entry.loadKg != null ? entry.loadKg : lastKg ?? p.loadKg;
    return kg == null ? '' : String(Number(kg));
  };
  const setCell = (n: number, f: 'reps' | 'kg', v: string) => setDrafts((d) => ({ ...d, [dkey(n)]: { ...d[dkey(n)], [f]: v.replace(',', '.') } }));
  const num = (v: string) => { const x = Number(v.trim()); return v.trim() !== '' && Number.isFinite(x) && x >= 0 ? x : null; };
  const rowValid = (n: number) => num(cell(n, 'reps')) !== null && (!loaded || cell(n, 'kg').trim() === '' || num(cell(n, 'kg')) !== null);
  const setBody = (n: number, pain: boolean) => {
    const r = num(cell(n, 'reps')) ?? 0;
    // Correcting reps/kg on a saved set keeps its recorded effort and pain.
    const st = logged.find((x: any) => x.set_number === n);
    return { exerciseId: p.exerciseId, setNumber: n, reps: p.timed ? 0 : Math.round(r), seconds: p.timed ? Math.round(r) : undefined, loadKg: loaded ? num(cell(n, 'kg')) : null,
      rpe: st?.rpe != null ? Number(st.rpe) : entry.rpe, rir: st ? st.rir ?? undefined : entry.rir, pain: !!st?.pain || pain };
  };
  const merge = (saved: any[]) => setW((x: any) => ({ ...x, sets: [...x.sets.filter((y: any) => !saved.some((s) => s.exercise_id === y.exercise_id && s.set_number === y.set_number)), ...saved] }));

  async function logSet(n: number) {
    setBusy(true); setError(null);
    try {
      const wasNew = !usedSets.has(n);
      const s = await api(`/workouts/${id}/sets`, { method: 'PUT', body: setBody(n, entry.pain) });
      merge([s]);
      setDrafts((d) => { const x = { ...d }; delete x[dkey(n)]; return x; });
      const remaining = rows.filter((r) => r !== n && !usedSets.has(r)).length;
      setEntry({ rpe: entry.rpe, pain: false });
      if (wasNew) { if (remaining) setRest(restOverride ?? p.restSec); else await finishExercise('full'); }
    } catch (err) { setError(err); } finally { setBusy(false); }
  }
  // Re-finishing an exercise (Next on a done exercise, or an added set) keeps its saved rating unless re-rated, and never clears its pain report.
  async function finishExercise(status: 'full' | 'partial' | 'skipped') {
    const tech = technique;
    const pain = logged.some((s: any) => s.pain) || entry.pain || !!savedLog?.pain_reported;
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
      for (const n of rows) if (!usedSets.has(n)) saved.push(await api(`/workouts/${id}/sets`, { method: 'PUT', body: setBody(n, n === nextSet && entry.pain) }));
      merge(saved);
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
        if (nextSet) setDrafts((d) => {
          const k = dkey(nextSet), cur = { ...d[k] };
          if (a.reps !== undefined) delete cur.reps;
          if (a.loadKg !== undefined) delete cur.kg;
          return { ...d, [k]: cur };
        });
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
  const allSetsDone = !nextSet;
  const EFFORT = [{ value: '5', label: t('effortEasy') }, { value: '7', label: t('effortGood') }, { value: '9', label: t('effortHard') }, { value: '10', label: t('wlMax') }];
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

      <Card style={{ gap: 6, padding: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 }}>
          <T variant="label" style={{ width: 34, textAlign: 'center' }}>{t('set')}</T>
          <T variant="label" style={{ flex: 1.3, textAlign: 'center' }}>{t('wlLast')}</T>
          {loaded ? <T variant="label" style={{ flex: 1, textAlign: 'center' }}>KG</T> : null}
          <T variant="label" style={{ flex: 1, textAlign: 'center' }}>{p.timed ? t('wlSec') : t('reps')}</T>
          <View style={{ width: 44 }} />
        </View>
        {rows.map((n) => {
          const st = logged.find((x: any) => x.set_number === n);
          const now = n === nextSet;
          const box = { flex: 1, minWidth: 0, height: 46, borderRadius: 10, textAlign: 'center' as const, fontSize: 18, fontWeight: '700' as const, color: c.text, backgroundColor: st ? 'transparent' : c.surface2, borderWidth: 1, borderColor: now ? c.accent : st ? c.success + '55' : c.border };
          return (
            <View key={n} testID={`set-row-${n}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 4, borderRadius: 12, backgroundColor: st ? c.success + '1F' : 'transparent' }}>
              <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: now ? c.accent : c.surface2 }}>
                <T style={{ fontWeight: '700' }} color={now ? c.accentText : c.text}>{n}</T>
              </View>
              <T variant="small" style={{ flex: 1.3, textAlign: 'center' }}>{prev ? `${prev.load_kg ? `${Number(prev.load_kg)} × ` : ''}${prev.reps}` : '—'}</T>
              {loaded ? <TextInput testID={`set-${n}-kg`} accessibilityLabel={`${t('set')} ${n} kg`} value={cell(n, 'kg')} onChangeText={(v) => setCell(n, 'kg', v)} keyboardType="decimal-pad" selectTextOnFocus placeholder="0" placeholderTextColor={c.muted} style={box} /> : null}
              <TextInput testID={`set-${n}-reps`} accessibilityLabel={`${t('set')} ${n} ${p.timed ? t('seconds') : t('reps')}`} value={cell(n, 'reps')} onChangeText={(v) => setCell(n, 'reps', v)} keyboardType="number-pad" selectTextOnFocus style={box} />
              <Pressable testID={`set-${n}-check`} accessibilityRole="button" accessibilityLabel={`${t('completeSet')} ${n}`} disabled={busy || !rowValid(n)} onPress={() => logSet(n)}
                style={{ width: 44, height: 46, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: st ? c.success : now ? c.accent : c.surface2 }}>
                <Ionicons name={st?.pain ? 'warning' : 'checkmark'} size={24} color={st || now ? '#fff' : c.muted} />
              </Pressable>
            </View>
          );
        })}
        <Button testID="add-set" variant="ghost" icon="add" title={t('wlAddSet')} onPress={() => setExtra((x) => ({ ...x, [p.exerciseId]: (x[p.exerciseId] ?? 0) + 1 }))} />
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
        <Button testID="log-set" icon="arrow-forward" title={t('next')} onPress={() => finishExercise('full')} />
      ) : (
        <Card style={{ gap: 14 }}>
          <Chips label={t('effortQ')} options={EFFORT} value={String([5, 7, 9, 10].reduce((a, b) => (Math.abs(b - entry.rpe) < Math.abs(a - entry.rpe) ? b : a)))} onChange={(v: string) => setEntry({ ...entry, rpe: Number(v) })} />
          <Row style={{ flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <Chips multi options={[{ value: 'pain', label: t('painDuring') }]} value={entry.pain ? ['pain'] : []} onChange={(v: string[]) => setEntry({ ...entry, pain: v.includes('pain') })} />
          </Row>
          <Chips label={t('technique')} options={[{ value: 'good', label: t('good') }, { value: 'fair', label: t('fair') }, { value: 'poor', label: t('poor') }]} value={technique} onChange={setTechnique} />
          <ErrorBox error={error} />
          {rows.length - logged.length > 1 ? <Button testID="done-as-planned" icon="checkmark-done" title={`${t('doneAsPlanned')} (${rows.length - logged.length} ${t('wlSets')})`} onPress={doneAsPlanned} disabled={busy || rows.some((n) => !usedSets.has(n) && !rowValid(n))} /> : null}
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
