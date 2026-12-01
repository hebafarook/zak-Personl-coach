import { router } from 'expo-router';
import { Fragment, useState } from 'react';
import { Bar, Bullets, Button, Card, Chips, ErrorBox, Loading, Pill, Row, Screen, T } from '../../components/ui';
import { useApi } from '../../lib/hooks';
import { programLabels } from '../../lib/i18n';
import { useSession } from '../../lib/session';

type View3 = 'macro' | 'meso' | 'micro';
const pretty = (id: string) => id.replace(/^[a-z]+_/, '').replace(/_/g, ' ');
const fmt = (iso: string, locale: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString(locale, { month: 'short', day: 'numeric', timeZone: 'UTC' });
const weekday = (iso: string, locale: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale, { weekday: 'short', timeZone: 'UTC' });

export default function ProgramScreen() {
  const { t, c, locale } = useSession();
  const { data, error, loading, reload } = useApi<any>('/program');
  const versions = useApi<any[]>('/program/versions');
  const adjustments = useApi<any[]>('/program/adjustments');
  const [view, setView] = useState<View3>('macro');
  const [week, setWeek] = useState<number | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  if (loading && !data) return <Loading />;
  if (!data) return <Screen><ErrorBox error={error} onRetry={reload} /></Screen>;
  const p = data.program;
  const per = data.periodization;
  const base = data.baseline;
  const today = new Date().toISOString().slice(0, 10);
  const currentWeek = per?.micro.find((w: any) => w.startDate <= today && today <= w.endDate)?.week ?? 1;
  const selWeek = per?.micro.find((w: any) => w.week === (week ?? currentWeek)) ?? per?.micro[0];
  const weekColor = (k: string) => (k === 'deload' ? c.success : k === 'overload' ? c.warn : c.accent);

  return (
    <Screen>
      <T variant="h1" accessibilityRole="header">{programLabels[p.programType]?.[locale]}</T>
      <Row><Pill text={`${t('phase')} ${p.phase} · ${p.phaseName}`} /><Pill text={`v${data.version}`} color={c.muted} /></Row>
      {per ? (
        <Chips options={[{ value: 'macro', label: t('macro') }, { value: 'meso', label: t('meso') }, { value: 'micro', label: t('micro') }]} value={view} onChange={(v: View3) => setView(v)} />
      ) : null}

      {per && view === 'macro' ? (
        <>
          <T variant="small">{t('macroHint')}</T>
          {base ? (
            <Card style={{ borderColor: c.accent }}>
              <T variant="label">{t('startingPoint')} · {fmt(base.date, locale)}</T>
              <Row style={{ flexWrap: 'wrap' }}>
                <Pill text={`${t('startPhase')} ${per.startPhase}`} />
                <Pill text={`${t('targetPhase')} ${per.targetPhase}`} color={c.success} />
                {base.fitnessLevel?.level ? <Pill text={base.fitnessLevel.level} color={c.muted} /> : null}
              </Row>
              <Bullets items={base.reasons.slice(0, 3)} />
              {base.improvementAreas?.length ? <T variant="small">{base.improvementAreas.slice(0, 3).join(' · ')}</T> : null}
            </Card>
          ) : null}
          <T variant="small">{fmt(per.startDate, locale)} → {fmt(per.endDate, locale)} · {per.totalWeeks} {t('weeks')}</T>
          {per.macro.map((m: any) => (
            <Card key={m.index} onPress={m.status === 'current' ? () => setView('meso') : undefined} style={{ borderColor: m.status === 'current' ? c.text : c.border }} accessibilityLabel={`${m.phaseName}`}>
              <Row style={{ justifyContent: 'space-between' }}>
                <T variant="h3">{m.index}. {t('phase')} {m.phase} · {m.phaseName}</T>
              </Row>
              <Row style={{ flexWrap: 'wrap' }}>
                <Pill text={m.status === 'current' ? t('current') : t('upcoming')} color={m.status === 'current' ? c.success : c.muted} />
                <Pill text={`${m.weeks} ${t('weeks')}`} color={c.muted} />
                <Pill text={`${fmt(m.startDate, locale)} – ${fmt(m.endDate, locale)}`} color={c.muted} />
              </Row>
              <T variant="small">{m.goal}</T>
              <T variant="small">{t('setsReps')}: {m.sets} × {m.reps} · {m.intensity} · {t('tempo')} {m.tempo} · {t('rest')} {m.restSec}s</T>
              <T variant="small">{t('endsWith')}: {m.endsWith}</T>
            </Card>
          ))}
        </>
      ) : null}

      {per && view === 'meso' ? (
        <>
          <T variant="small">{t('mesoHint')}</T>
          {per.micro.map((w: any) => (
            <Card key={w.week} onPress={() => { setWeek(w.week); setView('micro'); }} accessibilityLabel={`${t('week')} ${w.week}`} style={{ borderColor: w.week === currentWeek ? c.text : c.border }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <T variant="h3">{t('week')} {w.week}</T>
                <Pill text={w.label} color={weekColor(w.kind)} />
              </Row>
              <T variant="small">{fmt(w.startDate, locale)} – {fmt(w.endDate, locale)} · {w.sessions} {t('sessions')}</T>
              <T variant="small">{w.focus}</T>
              <Row style={{ justifyContent: 'space-between' }}><T variant="label">{t('volumeTarget')}</T><T variant="small">{w.volumePct}%</T></Row>
              <Bar pct={(w.volumePct / 110) * 100} color={weekColor(w.kind)} />
              <T variant="small">{t('effortTarget')}: {w.rpe}</T>
              {w.milestones.length ? <T variant="small" color={c.success}>{w.milestones.join(' · ')}</T> : null}
            </Card>
          ))}
        </>
      ) : null}

      {per && view === 'micro' && selWeek ? (
        <>
          <T variant="small">{t('microHint')}</T>
          <Chips options={per.micro.map((w: any) => ({ value: String(w.week), label: `${t('week')} ${w.week}` }))} value={String(selWeek.week)} onChange={(v: string) => { setWeek(Number(v)); setOpen(null); }} />
          <Row style={{ flexWrap: 'wrap' }}><Pill text={selWeek.label} color={weekColor(selWeek.kind)} /><Pill text={`${t('volumeTarget')} ${selWeek.volumePct}%`} color={c.muted} /><Pill text={`RPE ${selWeek.rpe}`} color={c.muted} /></Row>
          {selWeek.days.map((d: any) => {
            const tpl = d.templateKey ? p.templates.find((x: any) => x.key === d.templateKey) : null;
            const isOpen = open === d.day;
            return (
              <Fragment key={d.day}>
              <Card onPress={tpl ? () => setOpen(isOpen ? null : d.day) : undefined} accessibilityLabel={`${t('day')} ${d.day}`} style={{ borderColor: d.date === today ? c.text : c.border, padding: 12 }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <T variant="label">{weekday(d.date, locale)} {fmt(d.date, locale)} · {t('day')} {d.day}</T>
                  <Pill text={d.type.replace('_', ' ')} color={d.type === 'workout' ? c.accent : d.type === 'reassessment' ? c.warn : d.type === 'active_recovery' ? c.success : c.muted} />
                </Row>
                {tpl ? <T variant="h3">{tpl.title}</T> : null}
                {tpl ? <T variant="small">{tpl.focus} · ~{tpl.estimatedMinutes} {t('minutesShort')}</T> : null}
                {d.milestone ? <T variant="small" color={c.success}>{d.milestone}{d.photoDay ? ' · 📷' : ''}</T> : null}
                {tpl && isOpen ? tpl.sections.map((s: any) => (
                  <T key={s.key} variant="small">{s.title}: {s.items.map((i: any) => `${pretty(i.exerciseId)} ${s.key === 'resistance' && selWeek.volumePct < 100 ? Math.max(1, Math.round((i.sets * selWeek.volumePct) / 100)) : i.sets}×${i.timed && i.reps >= 120 ? `${Math.round(i.reps / 60)}min` : `${i.reps}${i.timed ? 's' : ''}`}${i.loadKg ? ` @${i.loadKg}kg` : ''}`).join(', ')}</T>
                )) : null}
              </Card>
              {d.date === today && tpl ? <Button title={t('today')} onPress={() => router.push('/today')} /> : null}
              </Fragment>
            );
          })}
        </>
      ) : null}

      <Card><Bullets items={p.rationale} />{p.correctiveFocus.length ? <T variant="small">Corrective focus: {p.correctiveFocus.join(', ').replace(/_/g, ' ')}</T> : null}</Card>
      <Card>
        <T variant="h3">{t('recentChanges')}</T>
        {(adjustments.data ?? []).slice(0, 15).map((a: any, i: number) => <T key={i} variant="small">v{a.to_version} · {a.adjustment.reason}</T>)}
      </Card>
      <Card>
        <T variant="h3">{t('versions')}</T>
        {(versions.data ?? []).map((v: any) => <Row key={v.version}><Pill text={`v${v.version}`} color={v.is_active ? c.success : c.muted} /><T variant="small" style={{ flex: 1 }}>{v.reason} · {new Date(v.created_at).toLocaleDateString()}</T></Row>)}
      </Card>
    </Screen>
  );
}
