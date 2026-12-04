import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SheetBackdrop } from '@/components/sheet-backdrop';
import { AppText, Avatar, Button, IconButton } from '@/components/ui';
import { Colors, Spacing, screenColumn } from '@/constants/theme';
import { api } from '@/lib/api';
import { goBack } from '@/lib/navigation';
import { themedStyles } from '@/lib/themed-styles';
import type { Relation, SearchResult } from '@/lib/types';

/**
 * "Add friend" for someone's invite: opened by their link (piccap://add/<username>) or by
 * scanning their QR code in the app.
 */
export default function AddFriendScreen() {
  const { username } = useLocalSearchParams<{ username: string }>();
  const [user, setUser] = useState<SearchResult | null | undefined>(undefined);
  const [relation, setRelation] = useState<Relation>('none');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const name = (username ?? '').replace(/^@/, '').toLowerCase();
    api
      .searchUsers(name)
      .then((list) => {
        const found = list.find((u) => u.username.toLowerCase() === name) ?? null;
        setUser(found);
        if (found) setRelation(found.relation);
      })
      .catch((e) => {
        setUser(null);
        setError((e as Error).message);
      });
  }, [username]);

  async function add() {
    if (!user) return;
    setBusy(true);
    setError(null);
    try {
      if (relation === 'incoming' && user.requestId) {
        await api.acceptFriendRequest(user.requestId);
        setRelation('friend');
      } else {
        const r = await api.sendFriendRequest(user.username);
        setRelation(r.status === 'accepted' ? 'friend' : 'outgoing');
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const close = () => goBack('/');

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <SheetBackdrop />
      <View style={styles.header}>
        <AppText variant="title" style={{ fontSize: 22 }}>
          Kết bạn
        </AppText>
        <IconButton name="close" onPress={close} />
      </View>

      <View style={styles.body}>
        {user === undefined ? (
          <ActivityIndicator color={Colors.text} />
        ) : user === null ? (
          <>
            <AppText variant="heading">Không tìm thấy @{username}</AppText>
            <AppText variant="muted" style={{ textAlign: 'center' }}>
              {error ?? 'Liên kết hoặc mã QR này có thể đã cũ.'}
            </AppText>
            <Button title="Đóng" variant="secondary" onPress={close} style={styles.button} />
          </>
        ) : (
          <>
            <Avatar user={user} size={104} ring />
            <AppText variant="title" style={{ fontSize: 24, marginTop: Spacing.two }}>
              {user.displayName}
            </AppText>
            <AppText variant="muted">@{user.username}</AppText>
            <View style={{ height: Spacing.four }} />
            {relation === 'self' ? (
              <AppText variant="muted">Đây là mã của chính bạn</AppText>
            ) : relation === 'friend' ? (
              <>
                <AppText style={{ color: Colors.accent, fontWeight: '700' }}>
                  Hai bạn đã là bạn bè 🎉
                </AppText>
                <Button title="Xong" onPress={close} style={styles.button} />
              </>
            ) : relation === 'outgoing' ? (
              <>
                <AppText variant="muted">Đã gửi lời mời, chờ {user.displayName} chấp nhận</AppText>
                <Button title="Xong" variant="secondary" onPress={close} style={styles.button} />
              </>
            ) : (
              <Button
                title={relation === 'incoming' ? 'Chấp nhận lời mời' : 'Kết bạn'}
                icon="addFriend"
                loading={busy}
                onPress={add}
                style={styles.button}
              />
            )}
            {error && <AppText style={{ color: Colors.danger }}>{error}</AppText>}
            <Button
              title="Xem danh sách bạn bè"
              variant="ghost"
              onPress={() => router.replace('/friends')}
              style={styles.button}
            />
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = themedStyles(() => ({
  safe: { ...screenColumn, backgroundColor: Colors.screen },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
    padding: Spacing.four,
  },
  button: { alignSelf: 'stretch', marginTop: Spacing.two },
}));
