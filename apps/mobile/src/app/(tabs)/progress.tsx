import { View } from 'react-native';
import { Bar, Card, ErrorBox, Loading, Pill, Row, Screen, T } from '../../components/ui';
import { useApi } from '../../lib/hooks';
import { useSession } from '../../lib/session';

function Spark({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(1, ...values);
  return <Row style={{ alignItems: 'flex-end', height: 60, gap: 4 }}>{values.map((v, i) => <View key={i} style={{ flex: 1, maxWidth: 24, height: `${Math.max(4, (v / max) * 100)}%`, backgroundColor: color, borderRadius: 4 }} />)}</Row>;
}

export default function Progress() {
  const { t, c } = useSession();
  const { data, error, loading, reload } = useApi<any>('/progress');
  if (loading && !data) return <Loading />;
  if (!data) return <Screen><ErrorBox error={error} onRetry={reload} /></Screen>;
  return (
    <Screen>
      <T variant="h1" accessibilityRole="header">{t('progress')}</T>
      <Card>
        <Row style={{ justifyContent: 'space-between' }}><T variant="label">{t('adherence')}</T><T variant="h2">{data.adherence.pct ?? 0}%</T></Row>
        <Bar pct={data.adherence.pct ?? 0} color={c.success} />
        <T variant="small">{data.adherence.confirmed}/{data.adherence.planned}</T>
      </Card>
      <Card><T variant="label">{t('volume')} (kg)</T>{data.workouts.length ? <Spark values={data.workouts.map((w: any) => w.volume ?? 0)} color={c.accent} /> : <T variant="small">—</T>}</Card>
      <Card><T variant="label">{t('readiness')}</T>{data.checkins.length ? <Spark values={data.checkins.map((x: any) => x.score)} color={c.success} /> : <T variant="small">—</T>}</Card>
      <Card>
        <T variant="label">{t('strength')}</T>
        {data.strength.length ? data.strength.map((s: any) => {
          const first = s.points[0], last = s.points[s.points.length - 1];
          return <Row key={s.name} style={{ justifyContent: 'space-between' }}><T style={{ flex: 1 }}>{s.name}</T><T variant="small">{first.load}→{last.load} kg{last.e1rm ? ` · e1RM ${last.e1rm}` : ''}</T></Row>;
        }) : <T variant="small">—</T>}
      </Card>
      <Card>
        <T variant="label">{t('milestones')}</T>
        {data.milestones.map((m: any) => <Row key={m.day}><Pill text={`${t('day')} ${m.day}`} color={m.reached ? c.success : c.muted} /><T variant="small" style={{ flex: 1 }}>{m.label}{m.photoDay ? ' · 📷' : ''}</T></Row>)}
      </Card>
      {data.baseline?.bodyMap?.length ? <Card><T variant="label">{t('baseline')} · body map</T>{data.baseline.bodyMap.map((b: any) => <T key={b.region} variant="small">{String(b.region).replace(/_/g, ' ')} — {b.severity}</T>)}</Card> : null}
      <Card><T variant="label">{t('recentChanges')}</T>{data.recentAdjustments.map((a: any, i: number) => <T key={i} variant="small">v{a.to_version} · {a.adjustment.reason}</T>)}</Card>
    </Screen>
  );
}
