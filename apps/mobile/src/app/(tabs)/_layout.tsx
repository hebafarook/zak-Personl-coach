import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { View } from 'react-native';
import { useSession } from '../../lib/session';

export default function TabLayout() {
  const { c, t } = useSession();
  const icon = (name: any) => function TabIcon({ color, size }: { color: any; size: number }) { return <Ionicons name={name} color={color} size={size} />; };
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: c.accent, tabBarInactiveTintColor: c.muted, tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.border, height: 64, paddingBottom: 8 }, tabBarLabelStyle: { fontSize: 12, fontWeight: '600' } }}>
      <Tabs.Screen name="today" options={{ title: t('today'), tabBarIcon: icon('today') }} />
      <Tabs.Screen name="program" options={{ title: t('program'), tabBarIcon: icon('calendar') }} />
      <Tabs.Screen name="zak" options={{ title: t('zak'), tabBarAccessibilityLabel: t('talkToZak'), tabBarIcon: ({ focused }) => (
        <View style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center', marginTop: -22, borderWidth: 4, borderColor: c.bg, opacity: focused ? 1 : 0.92 }}>
          <Ionicons name="mic" size={28} color="#fff" />
        </View>) }} />
      <Tabs.Screen name="nutrition" options={{ title: t('nutrition'), tabBarIcon: icon('nutrition') }} />
      <Tabs.Screen name="progress" options={{ title: t('progress'), tabBarIcon: icon('trending-up') }} />
    </Tabs>
  );
}
