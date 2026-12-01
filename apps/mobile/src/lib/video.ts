import * as Linking from 'expo-linking';

export interface HasVideo {
  name: string;
  videoUrl: string | null;
}

/** Opens a licensed or original uploaded video; exercises without one use the in-app animated demo. */
export function openVideo(e: HasVideo) {
  return e.videoUrl ? Linking.openURL(e.videoUrl) : undefined;
}
