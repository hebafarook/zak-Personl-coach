import { Card, ErrorBox, Loading, Screen, T } from '../../components/ui';
import { useApi } from '../../lib/hooks';
import { useSession } from '../../lib/session';

export default function Nutrition() {
  const { t, c } = useSession();
  const { data, error, loading, reload } = useApi<any>('/today');
  if (loading && !data) return <Loading />;
  if (!data) return <Screen><ErrorBox error={error} onRetry={reload} /></Screen>;
  const n = data.nutrition;
  return (
    <Screen>
      <T variant="h1" accessibilityRole="header">{t('nutrition')}</T>
      {n?.calories ? (
        <>
          <Card><T variant="label">{t('calories')} · {t('estimate')}</T><T variant="h1" color={c.accent}>{n.calories} kcal</T></Card>
          <Card><T variant="label">{t('protein')}</T><T variant="h2">{n.proteinG} g</T></Card>
          <Card><T variant="label">{t('water')}</T><T variant="h2">{n.waterL} L</T></Card>
        </>
      ) : null}
      {n?.note ? <T variant="small">{n.note}</T> : null}
      <Card><T variant="small">{t('nutritionSoon')}</T></Card>
    </Screen>
  );
}
