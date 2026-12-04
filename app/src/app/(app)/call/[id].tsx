import { useCameraPermissions, useMicrophonePermissions } from 'expo-camera';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { framePageUrl, PageFrame } from '@/components/page-frame';
import { AppText, Button } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { api, getAuthToken } from '@/lib/api';
import { goBack } from '@/lib/navigation';
import { themedStyles } from '@/lib/themed-styles';

/** The camera works only on a secure page: HTTPS, or this phone itself. */
const isSecure = (url: string) =>
  /^https:\/\//i.test(url) || /^http:\/\/(localhost|127\.0\.0\.1)[:/]/i.test(url);

/**
 * A video call, one to one or in a group. The call itself runs in a web page from the
 * PicCap server (WebRTC, which Expo Go has no native module for); this screen asks for
 * the camera and microphone, opens it, and closes when the page says the call ended.
 */
export default function CallScreen() {
  const {
    id,
    pageUrl: given,
    title,
  } = useLocalSearchParams<{
    id: string;
    pageUrl?: string;
    title?: string;
  }>();
  const [pageUrl, setPageUrl] = useState<string | null>(given ? framePageUrl(given) : null);
  const [error, setError] = useState<string | null>(null);
  const [camera, askCamera] = useCameraPermissions();
  const [mic, askMic] = useMicrophonePermissions();

  useEffect(() => {
    if (given) return;
    api
      .callConfig()
      .then((c) => setPageUrl(framePageUrl(c.pageUrl)))
      .catch((e) => setError((e as Error).message));
  }, [given]);

  useEffect(() => {
    if (camera && !camera.granted && camera.canAskAgain) void askCamera();
  }, [camera, askCamera]);
  useEffect(() => {
    if (mic && !mic.granted && mic.canAskAgain) void askMic();
  }, [mic, askMic]);

  const close = () => goBack('/messages');

  function onMessage(data: string) {
    try {
      const msg = JSON.parse(data) as { type: string };
      if (msg.type === 'ended') close();
    } catch {}
  }

  const allowed = camera?.granted && mic?.granted;
  const denied =
    (camera && !camera.granted && !camera.canAskAgain) || (mic && !mic.granted && !mic.canAskAgain);
  const problem =
    error ??
    (pageUrl && !isSecure(pageUrl)
      ? 'Gọi video cần máy chủ chạy HTTPS. Đặt PUBLIC_URL trong be/.env là địa chỉ tunnel HTTPS (ví dụ ngrok), rồi khởi động lại API.'
      : denied
        ? 'PicCap cần quyền camera và micro để gọi video.'
        : null);

  if (problem || !pageUrl || !allowed) {
    return (
      <SafeAreaView style={styles.center}>
        {problem ? (
          <>
            <AppText variant="heading" style={{ textAlign: 'center' }}>
              Chưa gọi được
            </AppText>
            <AppText variant="muted" style={{ textAlign: 'center' }}>
              {problem}
            </AppText>
            {denied && <Button title="Mở Cài đặt" onPress={() => Linking.openSettings()} />}
            <Button
              title="Đóng"
              variant="secondary"
              onPress={() => {
                // The call page never opened: stop it ringing for the others.
                api.declineCall(id).catch(() => {});
                close();
              }}
            />
          </>
        ) : (
          <ActivityIndicator color={Colors.text} />
        )}
      </SafeAreaView>
    );
  }

  const fragment = new URLSearchParams({
    call: id,
    token: getAuthToken() ?? '',
    title: title ?? '',
  }).toString();

  return (
    <View style={styles.root}>
      <PageFrame
        uri={`${pageUrl}#${fragment}`}
        onMessage={onMessage}
        onError={(message) => setError(message)}
      />
    </View>
  );
}

const styles = themedStyles(() => ({
  root: { flex: 1, backgroundColor: '#0B0B0F' },
  center: {
    flex: 1,
    backgroundColor: Colors.screen,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    padding: Spacing.four,
  },
}));
