import { Tabs } from 'expo-router';
import { Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 8);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#059669',
        tabBarInactiveTintColor: '#64748b',
        tabBarStyle: {
          height: 54 + bottomPad,
          paddingBottom: bottomPad,
          paddingTop: 6,
          backgroundColor: '#ffffff',
          borderTopColor: '#e2e8f0',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 16 }}>🏠</Text>,
        }}
      />
      <Tabs.Screen
        name="society"
        options={{
          title: 'Society',
          tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 16 }}>🏢</Text>,
        }}
      />
      <Tabs.Screen
        name="forum"
        options={{
          title: 'Forum',
          tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 16 }}>💬</Text>,
        }}
      />
      <Tabs.Screen
        name="services"
        options={{
          title: 'Services',
          tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 16 }}>🛠️</Text>,
        }}
      />
      <Tabs.Screen
        name="homes"
        options={{
          title: 'Homes',
          tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 16 }}>🔑</Text>,
        }}
      />
    </Tabs>
  );
}
