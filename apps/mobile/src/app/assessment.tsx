import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Bar, Bullets, Button, Card, Chips, ErrorBox, Input, Loading, NumberInput, Pill, Row, Screen, T } from '../components/ui';
import { api } from '../lib/api';
import { useSession } from '../lib/session';

const PAIN_REGIONS = ['neck', 'shoulder', 'upper_back', 'low_back', 'hip', 'knee', 'ankle', 'wrist', 'glutes', 'hamstrings', 'quads', 'calves', 'chest', 'core'];

export default function Assessment() {
  const { t, c, refresh } = useSession();
  const [state, setState] = useState<any>(null);
  const [values, setValues] = useState<Record<string, any>>({});
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [showIntro, setShowIntro] = useState(true);

  async function load() {
    setError(null);
    try { const s = await api('/assessments', { method: 'POST' }); setState(s); setValues({}); } catch (e) { setError(e); }
  }
  useEffect(() => {
    let alive = true;
    api('/assessments', { method: 'POST' }).then((s) => { if (alive) { setState(s); setValues({}); } }, (e) => { if (alive) setError(e); });
    return () => { alive = false; };
  }, []);

  async function submit(status: 'answered' | 'skipped' | 'unable') {
    setBusy(true); setError(null);
    try {
      const r = await api(`/assessments/${state.id}/answers`, { body: { itemId: state.next.id, status, values: status === 'answered' ? values : {} } });
      setState(r.state); setValues({}); setShowIntro(true);
    } catch (e) { setError(e); } finally { setBusy(false); }
  }
  async function clearance() {
    setBusy(true);
    try { setState(await api(`/assessments/${state.id}/clearance`, { body: { confirmed: true } })); } catch (e) { setError(e); } finally { setBusy(false); }
  }
  async function finish() {
    setBusy(true); setError(null);
    try { await api(`/assessments/${state.id}/complete`, { body: {} }); await refresh(); router.replace('/report'); } catch (e) { setError(e); } finally { setBusy(false); }
  }

  if (!state && !error) return <Loading />;
  if (!state) return <Screen><ErrorBox error={error} onRetry={load} /></Screen>;
  const item = state.next;
  const pct = state.total ? (state.completed / state.total) * 100 : 0;
  const setV = (k: string) => (v: any) => setValues((s) => ({ ...s, [k]: v }));

  const missingRequired = item ? item.fields.some((f: any) => !f.optional && f.type !== 'photo' && (f.sided ? [`${f.key}_left`, `${f.key}_right`] : [f.key]).some((k: string) => values[k] === undefined || values[k] === '' || (f.type === 'body_map' && false))) : false;

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="label">{t('assessmentTitle')} · {state.completed}/{state.total}</T>
        <Button variant="ghost" title={t('saveExit')} onPress={() => router.replace('/')} style={{ minHeight: 40 }} />
      </Row>
      <Bar pct={pct} />
      <Row style={{ flexWrap: 'wrap' }}>
        {state.categories.map((k: any) => <Pill key={k.key} text={`${k.key} ${k.completed}/${k.total}`} color={k.completed === k.total ? c.success : k.key === state.currentCategory ? c.accent : c.muted} />)}
      </Row>
      {state.safety.status === 'clearance_required' && !state.clearanceConfirmed ? (
        <Card style={{ borderColor: c.warn }}>
          <T variant="h3" color={c.warn}>{t('clearanceTitle')}</T>
          <T>{t('clearanceBody')}</T>
          <Bullets items={state.safety.reasons} />
          <Button variant="secondary" title={t('clearanceConfirm')} onPress={clearance} loading={busy} />
        </Card>
      ) : null}
      {state.categoryIntro && showIntro && item ? (
        <Card><T variant="label">ZAK</T><T>{state.categoryIntro}</T></Card>
      ) : null}
      {item ? (
        <Card>
          <T variant="label">{item.subcategory}</T>
          <T variant="h2">{item.prompt}</T>
          {item.why ? <><T variant="label">{t('whyMatters')}</T><T>{item.why}</T></> : null}
          {item.kind === 'test' ? (
            <View style={{ height: 160, borderRadius: 14, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={t('videoUnavailable')}>
              <T variant="small">{t('videoUnavailable')}</T>
            </View>
          ) : null}
          {item.protocol ? <><T variant="label">{t('protocol')}</T><T variant="small">{item.protocol}</T></> : null}
          {item.equipment?.length ? <><T variant="label">{t('equipmentNeeded')}</T><T>{item.equipment.join(', ').replace(/_/g, ' ')}</T></> : null}
          {item.instructions?.length ? <><T variant="label">{t('instructions')}</T><Bullets items={item.instructions} /></> : null}
          {item.camera ? <><T variant="label">{t('camera')}</T><T variant="small">{item.camera}</T></> : null}
          {item.safety?.length ? <><T variant="label" color={c.warn}>{t('safetyTitle')}</T><Bullets items={item.safety} /></> : null}
          {state.previous ? <T variant="small">{t('retest')} · #{state.previous.attempt + 1}</T> : null}
          {item.fields.map((f: any) => {
            if (f.type === 'photo') return null;
            const keys: [string, string][] = f.sided ? [[`${f.key}_left`, `${f.label} — L`], [`${f.key}_right`, `${f.label} — R`]] : [[f.key, f.label]];
            return keys.map(([k, label]) => {
              if (f.type === 'number') return <NumberInput key={k} testID={`field-${k}`} label={label} unit={f.unit} value={values[k]} onChange={setV(k)} />;
              if (f.type === 'boolean') return <Chips key={k} label={label} options={[{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }]} value={values[k] === undefined ? undefined : values[k] ? 'yes' : 'no'} onChange={(v: string) => setV(k)(v === 'yes')} />;
              if (f.type === 'choice') return <Chips key={k} label={label} options={f.options} value={values[k]} onChange={setV(k)} />;
              if (f.type === 'multi') return <Chips key={k} multi label={label} options={f.options} value={values[k] ?? []} onChange={setV(k)} />;
              if (f.type === 'body_map') return <Chips key={k} multi label={label} options={PAIN_REGIONS.map((r) => ({ value: r, label: r.replace('_', ' ') }))} value={values[k] ?? []} onChange={setV(k)} />;
              return <Input key={k} label={label} value={values[k] ?? ''} onChangeText={setV(k)} />;
            });
          })}
          <ErrorBox error={error} />
          <Button testID="answer-next" title={t('next')} onPress={() => submit('answered')} loading={busy} disabled={missingRequired} />
          <Row>
            <Button variant="secondary" title={t('skip')} onPress={() => submit('skipped')} style={{ flex: 1 }} />
            {item.kind === 'test' ? <Button variant="secondary" title={t('unable')} onPress={() => submit('unable')} style={{ flex: 1 }} /> : null}
          </Row>
        </Card>
      ) : (
        <Card>
          <T variant="h2">✓</T>
          <ErrorBox error={error} />
          <Button testID="finish-assessment" title={t('finishAssessment')} onPress={finish} loading={busy} />
        </Card>
      )}
    </Screen>
  );
}
