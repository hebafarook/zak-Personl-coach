import { router } from 'expo-router';
import { useState } from 'react';
import { Card, Chips, ErrorBox, Input, Loading, Pill, Row, Screen, T } from '../../components/ui';
import { useApi } from '../../lib/hooks';
import { useSession } from '../../lib/session';

const CATS = ['foam_roll', 'stretch', 'mobility', 'activation', 'core', 'balance', 'plyometric', 'resistance', 'speed_agility', 'cardio'];

export default function Library() {
  const { t } = useSession();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string | undefined>();
  const { data, error, loading, reload } = useApi<any[]>(`/exercises?${new URLSearchParams({ ...(q ? { q } : {}), ...(cat ? { category: cat } : {}) })}`);
  return (
    <Screen>
      <T variant="h1" accessibilityRole="header">{t('exerciseLibrary')}</T>
      <Input label={t('search')} value={q} onChangeText={setQ} />
      <Chips options={CATS.map((c) => ({ value: c, label: c.replace('_', ' ') }))} value={cat} onChange={(v: string) => setCat(v === cat ? undefined : v)} />
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data ? <Loading /> : (data ?? []).map((e) => (
        <Card key={e.id} onPress={() => router.push(`/exercises/${e.id}`)} accessibilityLabel={e.name}>
          <T variant="h3">{e.name}</T>
          <Row style={{ flexWrap: 'wrap' }}><Pill text={e.category} />{e.primary.slice(0, 3).map((m: string) => <Pill key={m} text={m.replace('_', ' ')} color="#A3ACB9" />)}</Row>
        </Card>
      ))}
    </Screen>
  );
}
