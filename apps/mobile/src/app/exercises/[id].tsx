import { router, useLocalSearchParams } from 'expo-router';
import { Bullets, Button, Card, ErrorBox, Loading, Pill, Row, Screen, T } from '../../components/ui';
import { STAB, WORK } from '../../components/ExerciseDemo';
import { VideoCard } from '../../components/VideoCard';
import { useApi } from '../../lib/hooks';
import { useSession } from '../../lib/session';

export default function ExerciseDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, c } = useSession();
  const { data: e, error, loading, reload } = useApi<any>(`/exercises/${id}`);
  if (loading && !e) return <Loading />;
  if (!e) return <Screen><ErrorBox error={error} onRetry={reload} /></Screen>;
  return (
    <Screen>
      <T variant="h1" accessibilityRole="header">{e.name}</T>
      <VideoCard exercise={e} height={180} />
      <Row style={{ flexWrap: 'wrap' }}>{e.primary.map((m: string) => <Pill key={m} text={m.replace('_', ' ')} color={WORK} />)}{e.secondary.map((m: string) => <Pill key={m} text={m.replace('_', ' ')} color={STAB} />)}</Row>
      <Card><T variant="label">{t('equipmentNeeded')}</T><T>{e.equipment.join(', ').replace(/_/g, ' ')}</T></Card>
      <Card><T variant="label">{t('instructions')}</T><Bullets items={e.technique} /><T variant="label">{t('breathing')}</T><T>{e.breathing}</T></Card>
      <Card><T variant="label">{t('mistakes')}</T><Bullets items={e.mistakes} /><T variant="label" color={c.warn}>{t('safetyTitle')}</T><T>{e.safety}</T></Card>
      {e.regression ? <Button variant="secondary" title={`${t('regression')}: ${e.regression.replace(/^[a-z]+_/, '').replace(/_/g, ' ')}`} onPress={() => router.push(`/exercises/${e.regression}`)} /> : null}
      {e.progression ? <Button variant="secondary" title={`${t('progressionL')}: ${e.progression.replace(/^[a-z]+_/, '').replace(/_/g, ' ')}`} onPress={() => router.push(`/exercises/${e.progression}`)} /> : null}
    </Screen>
  );
}
