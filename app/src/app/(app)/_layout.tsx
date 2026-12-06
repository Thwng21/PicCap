import { Stack, router, usePathname, useRootNavigationState } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { CallRinger } from '@/components/call-ringer';
import { DesktopSidebar } from '@/components/desktop-sidebar';
import { Colors } from '@/constants/theme';
import { useDesktop } from '@/lib/layout';
import { RealtimeProvider } from '@/lib/realtime';
import { takePendingInvite } from '@/lib/pending-invite';
import { UnreadProvider } from '@/lib/unread';

export default function AppLayout() {
  const desktop = useDesktop();
  const navKey = useRootNavigationState()?.key;
  const pathname = usePathname();

  // Signed in after opening someone's invite link (see pending-invite): show the
  // friends page with that person on top, ready to add.
  useEffect(() => {
    if (!navKey) return;
    const username = takePendingInvite();
    if (!username || pathname.startsWith('/add/')) return;
    router.push('/friends');
    router.push(`/add/${encodeURIComponent(username)}`);
    // Once, when the signed-in screens first show.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navKey]);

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
