import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSession } from '../lib/session';
import { radius, space } from '../lib/theme';

export function Screen({ children, scroll = true, style }: { children: React.ReactNode; scroll?: boolean; style?: ViewStyle }) {
  const { c, rtl } = useSession();
  const inner = <View style={[{ padding: space(4), gap: space(3), width: '100%', maxWidth: 760, alignSelf: 'center' }, style]}>{children}</View>;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, direction: rtl ? 'rtl' : 'ltr' }} edges={['top', 'left', 'right']}>
      {scroll ? <ScrollView contentContainerStyle={{ paddingBottom: space(10) }} keyboardShouldPersistTaps="handled">{inner}</ScrollView> : inner}
    </SafeAreaView>
  );
}

export function T({ children, variant = 'body', color, style, ...rest }: { children: React.ReactNode; variant?: 'h1' | 'h2' | 'h3' | 'body' | 'small' | 'label'; color?: string; style?: TextStyle; numberOfLines?: number; accessibilityRole?: any }) {
  const { c, rtl } = useSession();
  const v = { h1: { fontSize: 28, fontWeight: '800' }, h2: { fontSize: 22, fontWeight: '700' }, h3: { fontSize: 17, fontWeight: '700' }, body: { fontSize: 16 }, small: { fontSize: 13 }, label: { fontSize: 12, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' } }[variant] as TextStyle;
  return <Text {...rest} style={[{ color: color ?? (variant === 'small' || variant === 'label' ? c.muted : c.text), writingDirection: rtl ? 'rtl' : 'ltr', textAlign: rtl ? 'right' : 'left', lineHeight: v.fontSize! * 1.35 }, v, style]}>{children}</Text>;
}

export function Card({ children, style, onPress, accessibilityLabel }: { children: React.ReactNode; style?: ViewStyle; onPress?: () => void; accessibilityLabel?: string }) {
  const { c } = useSession();
  const s = [{ backgroundColor: c.surface, borderRadius: radius.lg, padding: space(4), gap: space(2), borderWidth: 1, borderColor: c.border }, style];
  if (onPress) return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={({ pressed }) => [...s, { opacity: pressed ? 0.85 : 1 }]}>{children}</Pressable>;
  return <View style={s}>{children}</View>;
}

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

export function Button({ title, onPress, variant = 'primary', disabled, loading, style, testID, icon }: { title: string; onPress?: () => void; variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; disabled?: boolean; loading?: boolean; style?: ViewStyle; testID?: string; icon?: IconName }) {
  const { c } = useSession();
  const bg = { primary: c.accent, secondary: c.surface2, ghost: 'transparent', danger: c.danger }[variant];
  const fg = variant === 'primary' || variant === 'danger' ? c.accentText : variant === 'ghost' ? c.accent : c.text;
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled: !!disabled }} disabled={disabled || loading} onPress={onPress}
      style={({ pressed }) => [{ minHeight: 52, borderRadius: radius.md, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: space(5), opacity: disabled ? 0.45 : pressed ? 0.85 : 1, borderWidth: variant === 'secondary' ? 1 : 0, borderColor: c.border }, style]}>
      {loading ? <ActivityIndicator color={fg} /> : <>{icon ? <Ionicons name={icon} size={20} color={fg} /> : null}<Text style={{ color: fg, fontSize: 16, fontWeight: '700' }}>{title}</Text></>}
    </Pressable>
  );
}

export function IconButton({ icon, label, onPress, active, testID }: { icon: IconName; label: string; onPress: () => void; active?: boolean; testID?: string }) {
  const { c } = useSession();
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6}
      style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? c.accent : c.surface2, opacity: pressed ? 0.8 : 1 })}>
      <Ionicons name={icon} size={22} color={active ? c.accentText : c.text} />
    </Pressable>
  );
}

/** Big −/+ control for gym use; the middle field also accepts typing. */
export function Stepper({ label, value, step, onChange, testID, unit }: { label: string; value: number; step: number; onChange: (n: number) => void; testID?: string; unit?: string }) {
  const { c } = useSession();
  const [txt, setTxt] = useState(String(value));
  const [prev, setPrev] = useState(value);
  // A blank or unreadable field reports NaN so callers can block saving instead of using the last number.
  if (!Object.is(value, prev)) { setPrev(value); if (!Number.isNaN(value) && parseFloat(txt.replace(',', '.')) !== value) setTxt(String(value)); }
  const bump = (d: number) => onChange(Math.max(0, Math.round(((Number.isNaN(value) ? 0 : value) + d) * 100) / 100));
  const side = (d: number) => (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label} ${d > 0 ? '+' : '-'}${step}`} onPress={() => bump(d)}
      style={({ pressed }) => ({ width: 48, height: 52, borderRadius: radius.md, backgroundColor: c.surface2, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
      <Ionicons name={d > 0 ? 'add' : 'remove'} size={24} color={c.text} />
    </Pressable>
  );
  return (
    <View style={{ flex: 1, gap: 6 }}>
      <T variant="label" style={{ textAlign: 'center' }}>{unit ? `${label} (${unit})` : label}</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {side(-step)}
        <TextInput testID={testID} accessibilityLabel={label} keyboardType="decimal-pad" value={txt} selectTextOnFocus
          onChangeText={(s) => { setTxt(s); onChange(parseFloat(s.replace(',', '.'))); }}
          style={{ flex: 1, minWidth: 44, height: 52, textAlign: 'center', fontSize: 24, fontWeight: '800', color: c.text, borderRadius: radius.md, backgroundColor: c.bg }} />
        {side(step)}
      </View>
    </View>
  );
}

export function Input({ label, ...props }: TextInputProps & { label: string }) {
  const { c, rtl } = useSession();
  return (
    <View style={{ gap: space(1) }}>
      <T variant="small">{label}</T>
      <TextInput accessibilityLabel={label} placeholderTextColor={c.muted} {...props}
        style={[{ minHeight: 50, borderRadius: radius.md, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface2, color: c.text, paddingHorizontal: space(3), fontSize: 16, textAlign: rtl ? 'right' : 'left' }, props.style as any]} />
    </View>
  );
}

export function NumberInput({ label, value, onChange, unit, testID }: { label: string; value: number | undefined; onChange: (n: number | undefined) => void; unit?: string; testID?: string }) {
  return <Input testID={testID} label={unit ? `${label} (${unit})` : label} keyboardType="decimal-pad" value={value === undefined || Number.isNaN(value) ? '' : String(value)}
    onChangeText={(s) => { const n = parseFloat(s.replace(',', '.')); onChange(s.trim() === '' ? undefined : Number.isNaN(n) ? undefined : n); }} />;
}

export function Chips<V extends string>({ options, value, onChange, multi, label }: { options: { value: V; label: string }[]; value: V | V[] | undefined; onChange: (v: any) => void; multi?: boolean; label?: string }) {
  const { c } = useSession();
  const selected = (v: V) => (multi ? ((value as V[]) ?? []).includes(v) : value === v);
  return (
    <View style={{ gap: space(1) }}>
      {label ? <T variant="small">{label}</T> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
        {options.map((o) => (
          <Pressable key={o.value} accessibilityRole={multi ? 'checkbox' : 'radio'} accessibilityState={{ checked: selected(o.value) }} accessibilityLabel={o.label}
            onPress={() => {
              if (!multi) return onChange(o.value);
              const arr = ((value as V[]) ?? []).slice();
              const i = arr.indexOf(o.value);
              if (i >= 0) arr.splice(i, 1); else arr.push(o.value);
              onChange(arr);
            }}
            style={{ minHeight: 44, paddingHorizontal: space(4), justifyContent: 'center', borderRadius: 999, borderWidth: 1, borderColor: selected(o.value) ? c.accent : c.border, backgroundColor: selected(o.value) ? c.accent : c.surface2 }}>
            <Text style={{ color: selected(o.value) ? c.accentText : c.text, fontWeight: '600' }}>{o.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function Scale({ label, value, onChange, min = 1, max = 10 }: { label: string; value: number; onChange: (n: number) => void; min?: number; max?: number }) {
  const opts = Array.from({ length: max - min + 1 }, (_, i) => ({ value: String(min + i), label: String(min + i) }));
  return <Chips label={`${label}: ${value}`} options={opts} value={String(value)} onChange={(v: string) => onChange(Number(v))} />;
}

export function Bar({ pct, color }: { pct: number; color?: string }) {
  const { c } = useSession();
  return <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }} style={{ height: 8, borderRadius: 4, backgroundColor: c.surface2, overflow: 'hidden' }}><View style={{ width: `${Math.max(0, Math.min(100, pct))}%`, height: '100%', backgroundColor: color ?? c.accent }} /></View>;
}

export function Row({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: space(2) }, style]}>{children}</View>;
}

export function Pill({ text, color }: { text: string; color?: string }) {
  const { c } = useSession();
  return <View style={{ alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: (color ?? c.accent) + '22' }}><Text style={{ color: color ?? c.accent, fontWeight: '700', fontSize: 12 }}>{text}</Text></View>;
}

export function Loading() {
  const { c } = useSession();
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}><ActivityIndicator color={c.accent} size="large" /></View>;
}

export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { c, t } = useSession();
  if (!error) return null;
  const msg = error instanceof Error ? error.message : String(error);
  return <Card style={{ borderColor: c.danger }}><T color={c.danger}>{t('error')}: {msg.replace(/_/g, ' ')}</T>{onRetry ? <Button variant="secondary" title={t('retry')} onPress={onRetry} /> : null}</Card>;
}

export function Bullets({ items }: { items: string[] }) {
  return <View style={{ gap: 4 }}>{items.map((s, i) => <T key={i}>• {s}</T>)}</View>;
}

export const styles = StyleSheet.create({ grow: { flex: 1 } });
