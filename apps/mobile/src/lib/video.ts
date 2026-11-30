import * as Linking from 'expo-linking';

export interface HasVideo { name: string; videoUrl: string | null }

/** Licensed/original media when uploaded; otherwise a YouTube search for a demonstration. */
export function videoLink(e: HasVideo): string {
  return e.videoUrl ?? `https://www.youtube.com/results?search_query=${encodeURIComponent(`${e.name} exercise proper form`)}`;
}

export function openVideo(e: HasVideo) {
  return Linking.openURL(videoLink(e));
}
