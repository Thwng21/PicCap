import { Stack } from 'expo-router';
import { View } from 'react-native';

import { CallRinger } from '@/components/call-ringer';
import { DesktopSidebar } from '@/components/desktop-sidebar';
import { Colors } from '@/constants/theme';
import { useDesktop } from '@/lib/layout';
import { RealtimeProvider } from '@/lib/realtime';
import { UnreadProvider } from '@/lib/unread';

export default function AppLayout() {
  const desktop = useDesktop();

  const stack = (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: Colors.screen },
        // On a laptop every section opens in the content area beside the sidebar.
        animation: desktop ? 'none' : undefined,
      }}>
      <Stack.Screen name="index" />
      {/* History slides up from the camera, like swiping up in Locket. */}
      <Stack.Screen
        name="history/index"
        options={{ animation: desktop ? 'none' : 'slide_from_bottom' }}
      />
      <Stack.Screen name="history/[day]" />
      <Stack.Screen name="friends" options={{ presentation: desktop ? 'card' : 'modal' }} />
      {/* Cards, not a modal: its settings screens push on top of it. */}
      <Stack.Screen name="profile/index" />
      <Stack.Screen name="profile/up" />
      <Stack.Screen name="profile/password" />
      <Stack.Screen name="profile/security" />
      <Stack.Screen name="profile/appearance" />
      <Stack.Screen name="messages/index" />
      <Stack.Screen name="messages/[friendId]" />
      {/* Full screen, no swipe back: hanging up is the way out. */}
      <Stack.Screen
        name="call/[id]"
        options={{ presentation: 'fullScreenModal', gestureEnabled: false }}
      />
      {/* No swipe back mid-chat: "Dừng" is the way out (it also leaves the room). */}
      <Stack.Screen name="meet" options={{ gestureEnabled: false }} />
      <Stack.Screen name="add/[username]" options={{ presentation: desktop ? 'card' : 'modal' }} />
      <Stack.Screen name="groups/new" options={{ presentation: desktop ? 'card' : 'modal' }} />
      <Stack.Screen name="groups/[id]/index" />
      <Stack.Screen name="groups/[id]/chat" />
    </Stack>
  );

  return (
    <RealtimeProvider>
      <UnreadProvider>
        {desktop ? (
          <View style={{ flex: 1, flexDirection: 'row', backgroundColor: Colors.screen }}>
            <DesktopSidebar />
            <View style={{ flex: 1 }}>{stack}</View>
          </View>
        ) : (
          stack
        )}
        <CallRinger />
      </UnreadProvider>
    </RealtimeProvider>
  );
}
