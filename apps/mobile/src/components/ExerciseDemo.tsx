import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';
import Svg, { Circle, Line, Rect } from 'react-native-svg';
import { boundsOf, demoFor, shapesAt, type Tone } from '../lib/demos';
import { useSession } from '../lib/session';
import { T } from './ui';

/** Original animated demonstration drawn in-app for any exercise in the library. */
export function ExerciseDemo({ exercise, height = 180 }: { exercise: { id: string; name: string; category?: string }; height?: number }) {
  const { t, c } = useSession();
  const demo = useMemo(() => demoFor(exercise), [exercise]);
  const [x0, y0, x1, y1] = useMemo(() => boundsOf(demo), [demo]);
  const [ms, setMs] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [slow, setSlow] = useState(false);
  const last = useRef<number | null>(null);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then((r) => { if (r) setPlaying(false); }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!playing) { last.current = null; return; }
    let raf = 0;
    const tick = (now: number) => {
      if (last.current != null) {
        const dt = Math.min(now - last.current, 100) * (slow ? 0.4 : 1);
        setMs((m) => (m + dt) % (demo.ms * demo.frames.length));
      }
      last.current = now;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, slow, demo]);

  const tone: Record<Tone, string> = { near: c.accent, far: c.muted, body: c.text, prop: c.muted, floor: c.border, weight: c.warn };
  const pad = 14;
  const vb = `${x0 - pad} ${y0 - pad} ${x1 - x0 + 2 * pad} ${y1 - y0 + 2 * pad}`;

  return (
    <View style={{ borderRadius: 16, backgroundColor: c.surface2, overflow: 'hidden' }}>
      <View testID="exercise-demo" accessible accessibilityRole="image" accessibilityLabel={`${t('demoLabel')}: ${exercise.name}`} style={{ height, padding: 8 }}>
        <Svg width="100%" height="100%" viewBox={vb} preserveAspectRatio="xMidYMid meet">
          {shapesAt(demo, ms).map((s, i) =>
            s.t === 'line' ? (
              <Line key={i} x1={s.a[0]} y1={s.a[1]} x2={s.b[0]} y2={s.b[1]} stroke={tone[s.tone]} strokeWidth={s.w} strokeLinecap="round" strokeDasharray={s.dash ? '3 3' : undefined} />
            ) : s.t === 'circle' ? (
              <Circle key={i} cx={s.c[0]} cy={s.c[1]} r={s.r} fill={s.fill ? tone[s.tone] : 'none'} stroke={s.fill ? undefined : tone[s.tone]} strokeWidth={s.fill ? 0 : 2} />
            ) : (
              <Rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} rx={2} fill={tone[s.tone]} opacity={0.45} />
            )
          )}
        </Svg>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingBottom: 10 }}>
        <Pressable testID="demo-play" accessibilityRole="button" accessibilityLabel={playing ? t('demoPause') : t('demoPlay')} onPress={() => setPlaying((v) => !v)} hitSlop={8}
          style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={playing ? 'pause' : 'play'} size={18} color="#fff" style={playing ? undefined : { marginLeft: 2 }} />
        </Pressable>
        <Pressable testID="demo-slow" accessibilityRole="button" accessibilityState={{ selected: slow }} accessibilityLabel={t('demoSlow')} onPress={() => setSlow((v) => !v)} hitSlop={8}
          style={{ paddingHorizontal: 10, height: 30, borderRadius: 15, borderWidth: 1, borderColor: slow ? c.accent : c.border, alignItems: 'center', justifyContent: 'center' }}>
          <T variant="small" color={slow ? c.accent : c.muted}>{t('demoSlow')}</T>
        </Pressable>
        <T variant="small" color={c.muted} style={{ flex: 1 }} numberOfLines={1}>{t('demoOriginal')}</T>
      </View>
    </View>
  );
}
