import { useEffect, useRef, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { Button, Card, Row, Screen, T } from '../../components/ui';
import { api } from '../../lib/api';
import { useSession } from '../../lib/session';

export default function Zak() {
  const { t, c, rtl } = useSession();
  const [msgs, setMsgs] = useState<{ role: string; text: string; safety?: boolean }[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const ref = useRef<any>(null);
  useEffect(() => { api('/coach/messages').then(setMsgs).catch(() => {}); }, []);
  async function send() {
    if (!text.trim()) return;
    const m = text.trim(); setText(''); setBusy(true);
    setMsgs((s) => [...s, { role: 'user', text: m }]);
    try { const r = await api('/coach/message', { body: { text: m } }); setMsgs((s) => [...s, { role: 'coach', text: r.text, safety: r.safety }]); }
    catch { setMsgs((s) => [...s, { role: 'coach', text: t('error') }]); }
    finally { setBusy(false); setTimeout(() => ref.current?.scrollToEnd(), 50); }
  }
  return (
    <Screen scroll={false} style={{ flex: 1 }}>
      <T variant="h1" accessibilityRole="header">ZAK</T>
      <Card style={{ padding: 12 }}><T variant="small">{t('voiceSoon')}</T></Card>
      <ScrollView ref={ref} style={{ flex: 1 }} contentContainerStyle={{ gap: 8, paddingVertical: 8 }}>
        {msgs.map((m, i) => (
          <View key={i} style={{ alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '85%', backgroundColor: m.safety ? c.danger : m.role === 'user' ? c.accent : c.surface, borderRadius: 16, padding: 12, borderWidth: m.role === 'user' ? 0 : 1, borderColor: c.border }}>
            <T color={m.role === 'user' || m.safety ? '#fff' : c.text}>{m.text}</T>
          </View>
        ))}
      </ScrollView>
      <Row>
        <TextInput testID="coach-input" accessibilityLabel={t('typeMessage')} value={text} onChangeText={setText} onSubmitEditing={send} placeholder={t('typeMessage')} placeholderTextColor={c.muted}
          style={{ flex: 1, minHeight: 50, borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface2, color: c.text, paddingHorizontal: 12, fontSize: 16, textAlign: rtl ? 'right' : 'left' }} />
        <Button title={t('send')} onPress={send} loading={busy} />
      </Row>
    </Screen>
  );
}
