import { router } from 'expo-router';
import { Bullets, Button, Card, ErrorBox, Loading, Pill, Row, Screen, T } from '../components/ui';
import { useApi } from '../lib/hooks';
import { programLabels } from '../lib/i18n';
import { useSession } from '../lib/session';

const srcColor = (c: any, s: string) => ({ observed: c.accent, estimated: c.warn, calculated: c.success, self_reported: c.muted, measured: c.success } as any)[s] ?? c.muted;

export default function Report() {
  const { t, c, locale } = useSession();
  const { data, error, loading, reload } = useApi<any>('/reports/latest');
  if (loading && !data) return <Loading />;
  if (!data) return <Screen><ErrorBox error={error} onRetry={reload} /></Screen>;
  const r = data.report;
  return (
    <Screen>
      <T variant="h1" accessibilityRole="header">{t('reportTitle')}</T>
      <T variant="small">{t('notDiagnosis')}</T>
      <Card>
        <T variant="label">{t('recommendedProgram')}</T>
        <T variant="h2">{programLabels[r.recommendedProgram]?.[locale] ?? r.recommendedProgram}</T>
        <T variant="label">{t('startingPhase')}</T>
        <T variant="h3" color={c.accent}>{t('phase')} {r.startingPhase}</T>
        <Bullets items={r.phaseReasons} />
        <T variant="small">{r.fitnessLevel.level ? `Level: ${r.fitnessLevel.level}. ` : ''}{r.fitnessLevel.reason}</T>
      </Card>
      {r.derived.length ? (
        <Card>
          <T variant="h3">Calculated & estimated</T>
          {r.derived.map((d: any) => (
            <Row key={d.key} style={{ justifyContent: 'space-between' }}>
              <T style={{ flex: 1 }}>{d.method}</T><T variant="h3">{d.value} {d.unit}</T><Pill text={d.source} color={srcColor(c, d.source)} />
            </Row>
          ))}
        </Card>
      ) : null}
      {r.domains.map((d: any) => (
        <Card key={d.domain}>
          <Row style={{ justifyContent: 'space-between' }}><T variant="h3">{d.domain}</T><Pill text={d.status === 'not_assessed' ? t('missingDomains') : d.level ?? d.status} color={d.status === 'not_assessed' ? c.muted : c.accent} /></Row>
          {d.lines.map((l: any) => <Row key={l.itemId} style={{ alignItems: 'flex-start' }}><T variant="small" style={{ flex: 1 }}>{l.label}: {l.summary}</T><Pill text={l.source} color={srcColor(c, l.source)} /></Row>)}
        </Card>
      ))}
      {r.asymmetries.length ? <Card><T variant="h3">{t('asymmetries')}</T><Bullets items={r.asymmetries.map((a: any) => `${a.test}: ${a.pct}${a.unit} (${a.weaker} weaker)`)} /></Card> : null}
      {r.compensationInsights.length ? (
        <Card>
          <T variant="h3">{t('compensations')}</T>
          {r.compensationInsights.map((ci: any) => (
            <Card key={ci.compensation} style={{ backgroundColor: c.surface2 }}>
              <T variant="h3">{ci.compensation.replace(/_/g, ' ')}</T>
              <T variant="small">{t('possiblyTight')}: {ci.possiblyTight.join(', ')}</T>
              <T variant="small">{t('possiblyWeak')}: {ci.possiblyWeak.join(', ')}</T>
              <T variant="small">{ci.note}</T>
            </Card>
          ))}
        </Card>
      ) : null}
      {r.bodyMap.length ? <Card><T variant="h3">{t('bodyMap')}</T>{r.bodyMap.map((b: any) => <Row key={b.region}><Pill text={b.severity} color={b.severity === 'attention' ? c.danger : c.warn} /><T style={{ flex: 1 }}>{String(b.region).replace(/_/g, ' ')} — {b.reasons.join('; ')}</T></Row>)}</Card> : null}
      {r.modifications.length ? <Card><T variant="h3">{t('modifications')}</T><Bullets items={r.modifications} /></Card> : null}
      {r.selfReported.length ? <Card><T variant="h3">Self-reported</T>{r.selfReported.map((s: any) => <T key={s.label} variant="small">{s.label}: {s.value}</T>)}</Card> : null}
      {r.missing.length ? <Card><T variant="h3">{t('missingDomains')}</T><T variant="small">{r.missing.join(', ')}</T></Card> : null}
      <Button testID="go-today" title={t('viewProgram')} onPress={() => router.replace('/today')} />
    </Screen>
  );
}
