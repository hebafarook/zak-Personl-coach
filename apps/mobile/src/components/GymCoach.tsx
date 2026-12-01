import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { api } from '../lib/api';
import { useSession } from '../lib/session';
import { Button, Card, Row, T } from './ui';

export type CoachAction =
  | { type: 'swap'; label: string; exerciseId: string }
  | { type: 'adjust'; label: string; loadKg?: number; reps?: number; restSec?: number }
  | { type: 'skip' | 'next' | 'stop' | 'video'; label: string };

interface Msg { role: 'user' | 'coach'; text: string; safety?: boolean; actions?: CoachAction[]; used?: boolean; exerciseId?: string }

// Quick prompts are sent in English so the rule-based coach can route them in any UI language.
const QUICK = [['qNext', "What's next?"], ['qHard', 'This is hard'], ['qEasy', 'This is too easy'], ['qBusy', 'The machine is taken'], ['qPain', 'It hurts'], ['qForm', 'How do I do this?']] as const;

export function GymCoach({ workoutId, exerciseId, onAction }: { workoutId: string; exerciseId?: string; onAction: (a: CoachAction) => Promise<void> | void }) {
  const { t, c, rtl } = useSession();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  async function send(shown: string, sent = shown) {
    if (!sent.trim() || busy) return;
    setText(''); setBusy(true);
    setMsgs((s) => [...s, { role: 'user', text: shown }]);
    try {
      const r = await api<any>(`/workouts/${workoutId}/coach`, { body: { text: sent.trim(), exerciseId } });
      setMsgs((s) => [...s, { role: 'coach', text: r.text, safety: r.safety, actions: r.actions, exerciseId }]);
    } catch { setMsgs((s) => [...s, { role: 'coach', text: t('error') }]); }
    finally { setBusy(false); }
  }
  async function act(mi: number, a: CoachAction) {
    setMsgs((s) => s.map((m, i) => (i === mi ? { ...m, used: true } : m)));
    await onAction(a);
  }

  return (
    <Card style={{ gap: 10 }} accessibilityLabel="gym-coach">
      <Row><Ionicons name="chatbubble-ellipses" size={20} color={c.accent} /><T variant="h3">{t('askZak')}</T></Row>
      {msgs.length === 0 ? <T variant="small" color={c.muted}>{t('coachIntro')}</T> : null}
      {msgs.slice(-6).map((m, k, arr) => {
        const i = msgs.length - arr.length + k;
        return (
          <View key={i} style={{ alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '92%', gap: 6 }}>
            <View style={{ backgroundColor: m.safety ? c.danger : m.role === 'user' ? c.accent : c.surface2, borderRadius: 14, padding: 10 }}>
              <T variant="small" color={m.role === 'user' || m.safety ? '#fff' : c.text}>{m.text}</T>
            </View>
            {m.actions?.length && !m.used && m.exerciseId === exerciseId ? (
              <Row style={{ flexWrap: 'wrap' }}>
                {m.actions.map((a, j) => <Button key={j} testID={`coach-action-${a.type}`} variant={a.type === 'stop' ? 'danger' : 'secondary'} title={a.label} onPress={() => act(i, a)} style={{ minHeight: 40, paddingHorizontal: 12 }} />)}
              </Row>
            ) : m.used ? <T variant="small" color={c.success}>✓ {t('applied')}</T> : null}
          </View>
        );
      })}
      <Row style={{ flexWrap: 'wrap', gap: 6 }}>
        {QUICK.map(([k, phrase]) => <Button key={k} testID={`coach-quick-${k}`} variant="ghost" title={t(k)} onPress={() => send(t(k), phrase)} disabled={busy} style={{ minHeight: 36, paddingHorizontal: 10, borderWidth: 1, borderColor: c.border }} />)}
      </Row>
      <Row>
        <TextInput testID="gym-coach-input" accessibilityLabel={t('typeMessage')} value={text} onChangeText={setText} onSubmitEditing={() => send(text)} placeholder={t('typeMessage')} placeholderTextColor={c.muted}
          style={{ flex: 1, minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface2, color: c.text, paddingHorizontal: 12, fontSize: 16, textAlign: rtl ? 'right' : 'left' }} />
        <Button title={t('send')} onPress={() => send(text)} loading={busy} style={{ minHeight: 44 }} />
      </Row>
    </Card>
  );
}
