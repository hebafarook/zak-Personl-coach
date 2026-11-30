import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';
import { useSession } from '../lib/session';
import { openVideo, type HasVideo } from '../lib/video';
import { Card, T } from './ui';

export function VideoCard({ exercise, height = 140, caption }: { exercise: HasVideo; height?: number; caption?: string }) {
  const { t, c } = useSession();
  return (
    <Card onPress={() => { openVideo(exercise).catch(() => {}); }} accessibilityLabel={`${t('watchHow')}: ${exercise.name}`} style={{ height, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface2 }}>
      <View testID="watch-video" style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="play" size={26} color="#fff" style={{ marginLeft: 3 }} />
      </View>
      <T variant="h3">{t('watchHow')}</T>
      <T variant="small" color={c.muted}>{exercise.videoUrl ? t('watchLicensed') : t('watchSearch')}{caption ? ` · ${caption}` : ''}</T>
    </Card>
  );
}
