import { Bullets, Card, ErrorBox, Loading, Pill, Row, Screen, T } from '../../components/ui';
import { useApi } from '../../lib/hooks';
import { programLabels } from '../../lib/i18n';
import { useSession } from '../../lib/session';

export default function ProgramScreen() {
  const { t, c, locale } = useSession();
  const { data, error, loading, reload } = useApi<any>('/program');
  const versions = useApi<any[]>('/program/versions');
  const adjustments = useApi<any[]>('/program/adjustments');
  if (loading && !data) return <Loading />;
  if (!data) return <Screen><ErrorBox error={error} onRetry={reload} /></Screen>;
  const p = data.program;
  const today = new Date().toISOString().slice(0, 10);
  return (
    <Screen>
      <T variant="h1" accessibilityRole="header">{programLabels[p.programType]?.[locale]}</T>
      <Row><Pill text={`${t('phase')} ${p.phase} · ${p.phaseName}`} /><Pill text={`v${data.version}`} color={c.muted} /></Row>
      <Card><Bullets items={p.rationale} />{p.correctiveFocus.length ? <T variant="small">Corrective focus: {p.correctiveFocus.join(', ').replace(/_/g, ' ')}</T> : null}</Card>
      <Card>
        <T variant="h3">{t('schedule')}</T>
        <Row style={{ flexWrap: 'wrap', gap: 6 }}>
          {p.schedule.map((d: any) => {
            const color = d.type === 'workout' ? c.accent : d.type === 'reassessment' ? c.warn : d.type === 'active_recovery' ? c.success : c.surface2;
            return (
              <Card key={d.day} style={{ width: 64, padding: 6, alignItems: 'center', gap: 2, borderColor: d.date === today ? c.text : d.milestone ? c.success : c.border, backgroundColor: color + (d.type === 'rest' ? '' : '33') }}>
                <T variant="small" style={{ textAlign: 'center' }}>{d.day}</T>
                <T variant="small" style={{ fontSize: 10, textAlign: 'center' }}>{d.templateKey ? p.templates.find((x: any) => x.key === d.templateKey)?.title.split(' ')[0] : d.type.replace('_', ' ')}</T>
                {d.photoDay ? <T variant="small" style={{ fontSize: 10, textAlign: 'center' }}>📷</T> : null}
              </Card>
            );
          })}
        </Row>
      </Card>
      {p.templates.map((tpl: any) => (
        <Card key={tpl.key}><T variant="h3">{tpl.title}</T><T variant="small">{tpl.focus} · ~{tpl.estimatedMinutes} {t('minutesShort')}</T></Card>
      ))}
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
