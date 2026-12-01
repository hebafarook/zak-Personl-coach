import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable } from 'react-native';
import { useSession } from '../lib/session';
import { openVideo, type HasVideo } from '../lib/video';
import { ExerciseDemo } from './ExerciseDemo';
import { T } from './ui';

/** In-app animated demo, plus a link to a licensed video when one has been uploaded. */
export function VideoCard({ exercise, height = 160, caption }: { exercise: HasVideo & { id: string; category?: string; primary?: string[]; secondary?: string[] }; height?: number; caption?: string }) {
  const { t, c } = useSession();
  return (
    <>
      <ExerciseDemo exercise={exercise} height={height} />
      {caption ? <T variant="small" color={c.muted}>{caption}</T> : null}
      {exercise.videoUrl ? (
        <Pressable testID="watch-video" accessibilityRole="button" accessibilityLabel={`${t('watchLicensed')}: ${exercise.name}`} onPress={() => { openVideo(exercise)?.catch(() => {}); }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name="videocam-outline" size={18} color={c.accent} />
          <T variant="small" color={c.accent}>{t('watchLicensed')}</T>
        </Pressable>
      ) : null}
    </>
  );
}
