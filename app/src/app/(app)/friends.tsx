import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  Share,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SheetBackdrop } from '@/components/sheet-backdrop';
import { Icon } from '@/components/icon';
import { AppText, Avatar, Button, Field, GroupAvatar, IconButton, Row } from '@/components/ui';
import { Colors, Radius, Spacing, screenColumn } from '@/constants/theme';
import { api } from '@/lib/api';
import { useMe } from '@/lib/auth';
import { useGroups } from '@/lib/groups';
import { useRealtime } from '@/lib/realtime';
import type { Friend, FriendRequest, SearchResult, ShareHistory, User } from '@/lib/types';
import { ShareHistorySheet, describeSharing } from '@/components/share-history-sheet';
import { goBack } from '@/lib/navigation';
import { themedStyles } from '@/lib/themed-styles';

export default function FriendsScreen() {
  const me = useMe();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [friends, setFriends] = useState<Friend[]>([]);
  const groups = useGroups();
  /**
   * The friendship waiting on "how much of your past to share?": sending a request,
   * accepting one, or changing it for an existing friend.
   */
  const [asking, setAsking] = useState<
    | { kind: 'send'; user: User }
    | { kind: 'accept'; requestId: string; user: User }
    | { kind: 'change'; user: Friend }
    | null
  >(null);

  function onSharePicked(choice: ShareHistory) {
    const a = asking;
    setAsking(null);
    if (!a) return;
    if (a.kind === 'send')
      void run(
        () => api.sendFriendRequest(a.user.username, choice),
        `Đã gửi lời mời tới @${a.user.username}`,
      );
    else if (a.kind === 'accept')
      void run(
        () => api.acceptFriendRequest(a.requestId, choice),
        `Bạn và ${a.user.displayName} đã là bạn bè`,
      );
    else void run(() => api.setSharing(a.user.id, choice), 'Đã cập nhật');
  }
  const [incoming, setIncoming] = useState<FriendRequest[]>([]);
  const [outgoing, setOutgoing] = useState<FriendRequest[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const [f, r] = await Promise.all([api.friends(), api.friendRequests()]);
    setFriends(f);
    setIncoming(r.incoming);
    setOutgoing(r.outgoing);
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh().catch(() => {});
    }, [refresh]),
  );

  // Someone accepted, sent, declined or cancelled a request, or unfriended: catch up now.
  useRealtime((e) => {
    if (e.type === 'friends.changed') refresh().catch(() => {});
  });

  // Search as you type, after a short pause.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const t = setTimeout(() => {
      setSearching(true);
      api
        .searchUsers(q)
        .then(setResults)
        .catch(() => setResults([]))
        .finally(() => setSearching(false));
    }, 300);
    return () => clearTimeout(t);
  }, [query]);

  async function run(action: () => Promise<unknown>, done?: string) {
    setMessage(null);
    try {
      await action();
      if (done) setMessage(done);
      await refresh();
      if (query.trim().length >= 2) setResults(await api.searchUsers(query.trim()));
    } catch (e) {
      setMessage((e as Error).message);
    }
  }

  function confirmUnfriend(friend: User) {
    const go = () => run(() => api.unfriend(friend.id));
    if (Platform.OS === 'web') {
      if (window.confirm(`Huỷ kết bạn với ${friend.displayName}?`)) void go();
      return;
    }
    Alert.alert('Huỷ kết bạn?', `${friend.displayName} sẽ không còn thấy ảnh của bạn.`, [
      { text: 'Không', style: 'cancel' },
      { text: 'Huỷ kết bạn', style: 'destructive', onPress: go },
    ]);
  }

  const actionFor = (u: SearchResult) => {
    switch (u.relation) {
      case 'friend':
        return <AppText variant="muted">Bạn bè</AppText>;
      case 'outgoing':
        return (
          <Button
            title="Đã gửi"
            variant="secondary"
            style={styles.smallButton}
            onPress={() => u.requestId && run(() => api.removeFriendRequest(u.requestId!))}
          />
        );
      case 'incoming':
        return (
          <Button
            title="Chấp nhận"
            style={styles.smallButton}
            onPress={() =>
              u.requestId && setAsking({ kind: 'accept', requestId: u.requestId, user: u })
            }
          />
        );
      default:
        return (
          <Button
            title="Thêm"
            icon="addFriend"
            style={styles.smallButton}
            onPress={() => setAsking({ kind: 'send', user: u })}
          />
        );
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <SheetBackdrop />
      <View style={styles.header}>
        <AppText variant="title" style={{ fontSize: 24 }}>
          Bạn bè
        </AppText>
        <IconButton name="close" onPress={() => goBack('/')} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive">
        <Pressable style={styles.invite} onPress={() => void shareInvite(me.username)}>
          <View style={{ flex: 1 }}>
            <AppText variant="caption">Username của bạn</AppText>
            <AppText variant="heading">@{me.username}</AppText>
          </View>
          <AppText style={{ color: Colors.accent, fontWeight: '700' }}>Chia sẻ</AppText>
        </Pressable>

        <Pressable
          style={({ pressed }) => [styles.newGroup, pressed && { opacity: 0.8 }]}
          onPress={() => router.push('/groups/new')}>
          <View style={styles.newGroupIcon}>
            <Icon name="addGroup" size={20} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <AppText style={{ fontWeight: '700' }}>Tạo nhóm</AppText>
            <AppText variant="muted" style={{ fontSize: 13 }}>
              Gom bạn bè vào một nhóm để chia sẻ ảnh và nhắn tin chung
            </AppText>
          </View>
          <Icon name="chevronRight" size={16} color={Colors.textMuted} />
        </Pressable>

        <Field
          placeholder="Tìm theo username hoặc tên…"
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
        />
        {message && <AppText variant="muted">{message}</AppText>}

        {query.trim().length >= 2 && (
          <Section title="Kết quả tìm kiếm">
            {searching && results.length === 0 ? (
              <ActivityIndicator color={Colors.text} />
            ) : results.length === 0 ? (
              <AppText variant="muted">Không tìm thấy ai</AppText>
            ) : (
              results.map((u) => (
                <UserRow key={u.id} user={u}>
                  {actionFor(u)}
                </UserRow>
              ))
            )}
          </Section>
        )}

        {incoming.length > 0 && (
          <Section title={`Lời mời kết bạn (${incoming.length})`}>
            {incoming.map((r) => (
              <UserRow key={r.id} user={r.user}>
                <Row style={{ gap: Spacing.two }}>
                  <Button
                    title="Đồng ý"
                    style={styles.smallButton}
                    onPress={() => setAsking({ kind: 'accept', requestId: r.id, user: r.user })}
                  />
                  <IconButton
                    name="close"
                    size={18}
                    onPress={() => run(() => api.removeFriendRequest(r.id))}
                  />
                </Row>
              </UserRow>
            ))}
          </Section>
        )}

        <Section title={`Bạn bè của bạn (${friends.length})`}>
          {friends.length === 0 ? (
            <AppText variant="muted">Tìm bạn bè bằng username để bắt đầu chia sẻ.</AppText>
          ) : (
            friends.map((f) => (
              <UserRow
                key={f.id}
                user={f}
                detail={describeSharing(f.mySharesFrom, f.friendsSince)}
                onDetailPress={() => setAsking({ kind: 'change', user: f })}>
                <Row style={{ gap: Spacing.two }}>
                  <IconButton
                    name="chat"
                    size={18}
                    onPress={() => router.push(`/messages/${f.id}`)}
                  />
                  <IconButton name="close" size={18} onPress={() => confirmUnfriend(f)} />
                </Row>
              </UserRow>
            ))
          )}
        </Section>

        {groups.length > 0 && (
          <Section title={`Nhóm của bạn (${groups.length})`}>
            {groups.map((g) => (
              <Pressable
                key={g.id}
                onPress={() => router.push({ pathname: '/groups/[id]', params: { id: g.id } })}
                style={({ pressed }) => [styles.userRow, pressed && { opacity: 0.7 }]}>
                <Row>
                  <GroupAvatar emoji={g.emoji} size={44} />
                  <View style={{ flex: 1 }}>
                    <AppText style={{ fontWeight: '700' }} numberOfLines={1}>
                      {g.name}
                    </AppText>
                    <AppText variant="muted" numberOfLines={1}>
                      {g.members.length} thành viên ·{' '}
                      {g.members
                        .slice(0, 3)
                        .map((m) => (m.id === me.id ? 'Bạn' : m.displayName.split(' ')[0]))
                        .join(', ')}
                    </AppText>
                  </View>
                  <IconButton
                    name="chat"
                    size={18}
                    onPress={() =>
                      router.push({ pathname: '/groups/[id]/chat', params: { id: g.id } })
                    }
                  />
                </Row>
              </Pressable>
            ))}
          </Section>
        )}

        {outgoing.length > 0 && (
          <Section title="Đã gửi lời mời">
            {outgoing.map((r) => (
              <UserRow key={r.id} user={r.user}>
                <Button
                  title="Huỷ"
                  variant="secondary"
                  style={styles.smallButton}
                  onPress={() => run(() => api.removeFriendRequest(r.id))}
                />
              </UserRow>
            ))}
          </Section>
        )}
      </ScrollView>
      <ShareHistorySheet
        visible={!!asking}
        name={asking?.user.displayName ?? null}
        onPick={onSharePicked}
        onClose={() => setAsking(null)}
      />
    </SafeAreaView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: Spacing.two }}>
      <AppText
        variant="caption"
        style={{ color: Colors.textSecondary, textTransform: 'uppercase' }}>
        {title}
      </AppText>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

function UserRow({
  user,
  children,
  detail,
  onDetailPress,
}: {
  user: User;
  children: React.ReactNode;
  /** A tappable line under the name, e.g. what you share with this friend. */
  detail?: string;
  onDetailPress?: () => void;
}) {
  return (
    <Row style={styles.userRow}>
      <Avatar user={user} size={44} />
      <View style={{ flex: 1 }}>
        <AppText style={{ fontWeight: '700' }} numberOfLines={1}>
          {user.displayName}
        </AppText>
        <AppText variant="muted" numberOfLines={1}>
          @{user.username}
        </AppText>
        {detail && (
          <Pressable onPress={onDetailPress} hitSlop={6}>
            <AppText style={styles.detail} numberOfLines={1}>
              {detail} ›
            </AppText>
          </Pressable>
        )}
      </View>
      {children}
    </Row>
  );
}

/** Shares my invite link: opened, it shows me with "Kết bạn", after sign-up if needed. */
async function shareInvite(username: string) {
  const text = `Kết bạn với mình (@${username}) trên PicCap nhé!`;
  try {
    const { url } = await api.myInvite();
    await Share.share({ message: `${text} ${url}`, url });
  } catch {
    // No link (offline): the username still lets them find me.
    await Share.share({ message: `${text} Username: @${username}` }).catch(() => {});
  }
}

const styles = themedStyles(() => ({
  safe: { ...screenColumn, backgroundColor: Colors.screen },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.three,
  },
  content: { padding: Spacing.three, paddingTop: 0, gap: Spacing.four },
  invite: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.three,
    borderRadius: Radius.md,
    backgroundColor: Colors.accentSoft,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    padding: Spacing.two,
    gap: Spacing.one,
  },
  userRow: { padding: Spacing.two },
  newGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
  },
  newGroupIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detail: { color: Colors.accent, fontSize: 12, fontWeight: '600', marginTop: 2 },
  smallButton: { height: 36, paddingHorizontal: Spacing.three },
}));
