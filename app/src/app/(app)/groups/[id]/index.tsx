import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Modal, Platform, Pressable, ScrollView, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FriendPicker } from '@/components/friend-picker';
import { Icon, type IconName } from '@/components/icon';
import { AppText, Avatar, Button, Field, GroupAvatar, IconButton } from '@/components/ui';
import { Colors, Radius, Spacing, screenColumn } from '@/constants/theme';
import { api } from '@/lib/api';
import { useMe } from '@/lib/auth';
import { GROUP_EMOJIS } from '@/lib/groups';
import { useRealtime } from '@/lib/realtime';
import type { Group, GroupMember, User } from '@/lib/types';
import { goBack } from '@/lib/navigation';
import { themedStyles } from '@/lib/themed-styles';
import { PicLoader } from '@/components/pic-loader';

function confirm(title: string, body: string, action: string, run: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n${body}`)) run();
    return;
  }
  Alert.alert(title, body, [
    { text: 'Không', style: 'cancel' },
    { text: action, style: 'destructive', onPress: run },
  ]);
}

/** A group's page: rename it, see and add members, open its chat or history, leave. */
export default function GroupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const [group, setGroup] = useState<Group | null>(null);
  const [friends, setFriends] = useState<User[]>([]);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('');
  const [adding, setAdding] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** A short confirmation after an admin action. */
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    api
      .group(id)
      .then(setGroup)
      .catch((e) => setError((e as Error).message));
    api
      .friends()
      .then(setFriends)
      .catch(() => {});
  }, [id]);

  useRealtime((event) => {
    if (event.type === 'group.updated' && event.group.id === id) setGroup(event.group);
    if (event.type === 'group.left' && event.groupId === id) router.dismissTo('/');
  });

  async function run(action: () => Promise<Group | void>) {
    setBusy(true);
    setError(null);
    try {
      const g = await action();
      if (g) setGroup(g);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (!group)
    return (
      <SafeAreaView style={[styles.safe, styles.center]}>
        {error ? (
          <>
            <AppText style={{ color: Colors.danger }}>{error}</AppText>
            <Button title="Quay lại" variant="secondary" onPress={() => goBack('/friends')} />
          </>
        ) : (
          <PicLoader label="Đang tải nhóm" />
        )}
      </SafeAreaView>
    );

  const isAdmin = group.myRole === 'admin';
  /** Admins and deputies add and remove members and can turn the chat off. */
  const canManage = isAdmin || group.myRole === 'deputy';
  const roleLabel = (r: GroupMember['role']) =>
    r === 'admin' ? 'Quản trị viên' : r === 'deputy' ? 'Phó nhóm' : null;

  function toggleDeputy(m: GroupMember) {
    const make = m.role !== 'deputy';
    confirm(
      make ? `Đặt ${m.displayName} làm phó nhóm?` : `Thu hồi quyền phó nhóm của ${m.displayName}?`,
      make
        ? 'Phó nhóm được thêm và xoá thành viên, và tắt cuộc trò chuyện nhóm.'
        : 'Họ sẽ trở lại là thành viên thường.',
      make ? 'Đặt làm phó nhóm' : 'Thu hồi',
      () => void run(() => api.setGroupRole(id, m.id, make ? 'deputy' : 'member')),
    );
  }

  function toggleChat(locked: boolean) {
    void run(() => api.setGroupChatLocked(id, locked)).then(
      (ok) =>
        ok && setNotice(locked ? 'Đã tắt cuộc trò chuyện nhóm' : 'Đã bật lại cuộc trò chuyện'),
    );
  }
  const memberIds = group.members.map((m) => m.id);

  function startEdit() {
    setName(group!.name);
    setEmoji(group!.emoji);
    setEditing(true);
  }

  async function saveEdit() {
    const ok = await run(() => api.updateGroup(id, { name: name.trim() || group!.name, emoji }));
    if (ok) setEditing(false);
  }

  async function addMembers() {
    const ok = await run(() => api.addGroupMembers(id, picked));
    if (ok) {
      setAdding(false);
      setPicked([]);
    }
  }

  function removeMember(m: GroupMember) {
    confirm(
      `Xoá ${m.displayName} khỏi nhóm?`,
      'Họ sẽ không còn thấy ảnh và tin nhắn của nhóm.',
      'Xoá',
      () =>
        void run(async () => {
          await api.removeGroupMember(id, m.id);
          return api.group(id);
        }),
    );
  }

  function clearChat() {
    confirm(
      'Xoá lịch sử trò chuyện?',
      `Mọi tin nhắn trong ${group!.name} sẽ bị xoá với tất cả thành viên. Không khôi phục được.`,
      'Xoá tin nhắn',
      async () => {
        if (await run(() => api.clearGroupChat(id))) setNotice('Đã xoá lịch sử trò chuyện');
      },
    );
  }

  function deleteGroup() {
    confirm(
      `Xoá nhóm ${group!.name}?`,
      'Nhóm và toàn bộ tin nhắn sẽ bị xoá, mọi thành viên rời nhóm. Ảnh đã gửi vẫn còn với người đã nhận. Không khôi phục được.',
      'Xoá nhóm',
      async () => {
        if (await run(() => api.deleteGroup(id))) router.dismissTo('/');
      },
    );
  }

  function leave() {
    confirm(
      'Rời nhóm?',
      group!.members.length === 1
        ? 'Bạn là người cuối cùng, nhóm sẽ bị xoá.'
        : 'Bạn sẽ không còn thấy ảnh và tin nhắn của nhóm.',
      'Rời nhóm',
      async () => {
        if (await run(() => api.removeGroupMember(id, me.id))) router.dismissTo('/');
      },
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <IconButton name="back" onPress={() => goBack('/friends')} />
        <AppText variant="heading">Thông tin nhóm</AppText>
        <IconButton name={editing ? 'check' : 'edit'} onPress={editing ? saveEdit : startEdit} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive">
        <View style={styles.hero}>
          <GroupAvatar emoji={editing ? emoji : group.emoji} size={96} />
          {editing ? (
            <>
              <View style={{ alignSelf: 'stretch' }}>
                <Field
                  value={name}
                  onChangeText={setName}
                  maxLength={250}
                  autoCapitalize="sentences"
                  autoFocus
                  style={{ textAlign: 'center' }}
                />
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: Spacing.two }}>
                {GROUP_EMOJIS.map((e) => (
                  <Pressable
                    key={e}
                    onPress={() => setEmoji(e)}
                    style={[styles.emoji, e === emoji && styles.emojiActive]}>
                    <AppText style={{ fontSize: 22 }}>{e}</AppText>
                  </Pressable>
                ))}
              </ScrollView>
            </>
          ) : (
            <>
              <AppText
                variant="title"
                numberOfLines={3}
                style={{ fontSize: 24, textAlign: 'center' }}>
                {group.name}
              </AppText>
              <AppText variant="muted">{group.members.length} thành viên</AppText>
            </>
          )}
        </View>

        <View style={styles.actions}>
          <Action
            icon="chat"
            label="Nhắn tin"
            onPress={() => router.push({ pathname: '/groups/[id]/chat', params: { id } })}
          />
          <Action
            icon="history"
            label="Lịch sử"
            onPress={() => router.push({ pathname: '/history', params: { groupId: id } })}
          />
          {canManage && (
            <Action icon="addFriend" label="Thêm người" onPress={() => setAdding(true)} />
          )}
        </View>

        {error && <AppText style={{ color: Colors.danger }}>{error}</AppText>}
        {notice && <AppText style={{ color: '#43E5A0', fontWeight: '600' }}>✓ {notice}</AppText>}

        <AppText variant="caption" style={styles.section}>
          Thành viên
        </AppText>
        <View style={styles.card}>
          {group.members.map((m) => (
            <View key={m.id} style={styles.member}>
              <Avatar user={m} size={44} />
              <View style={{ flex: 1 }}>
                <AppText style={{ fontWeight: '700' }} numberOfLines={1}>
                  {m.id === me.id ? `${m.displayName} (bạn)` : m.displayName}
                </AppText>
                <AppText
                  variant="muted"
                  numberOfLines={1}
                  style={
                    roleLabel(m.role)
                      ? { color: m.role === 'admin' ? Colors.accent : '#4CC3FF', fontWeight: '600' }
                      : undefined
                  }>
                  {roleLabel(m.role) ?? `@${m.username}`}
                </AppText>
              </View>
              {/* The admin names deputies and takes the role back. */}
              {isAdmin && m.id !== me.id && m.role !== 'admin' && (
                <Pressable
                  onPress={() => toggleDeputy(m)}
                  disabled={busy}
                  style={({ pressed }) => [
                    styles.rolePill,
                    m.role === 'deputy' && styles.rolePillRevoke,
                    pressed && { opacity: 0.7 },
                  ]}
                  accessibilityLabel={
                    m.role === 'deputy'
                      ? `Thu hồi quyền phó nhóm của ${m.displayName}`
                      : `Đặt ${m.displayName} làm phó nhóm`
                  }>
                  <AppText
                    style={[styles.rolePillText, m.role === 'deputy' && { color: Colors.danger }]}>
                    {m.role === 'deputy' ? 'Thu hồi' : '+ Phó nhóm'}
                  </AppText>
                </Pressable>
              )}
              {/* Admins remove anyone; deputies remove ordinary members. */}
              {m.id !== me.id &&
                (isAdmin ? m.role !== 'admin' : canManage && m.role === 'member') && (
                  <IconButton
                    name="close"
                    size={16}
                    onPress={() => removeMember(m)}
                    accessibilityLabel={`Xoá ${m.displayName} khỏi nhóm`}
                  />
                )}
            </View>
          ))}
        </View>

        {canManage && (
          <View style={{ gap: Spacing.two }}>
            <AppText variant="caption" style={styles.section}>
              Quản trị
            </AppText>
            <View style={styles.adminCard}>
              <View style={styles.adminRow}>
                <View style={[styles.adminIcon, { backgroundColor: 'rgba(76,195,255,0.16)' }]}>
                  <Icon name="lock" size={18} color="#4CC3FF" />
                </View>
                <View style={{ flex: 1 }}>
                  <AppText style={{ fontWeight: '700' }}>Tắt cuộc trò chuyện</AppText>
                  <AppText variant="muted" style={{ fontSize: 13 }}>
                    Chỉ hiện tin nhắn đã gửi, không ai gửi thêm được
                  </AppText>
                </View>
                <Switch
                  value={!!group.chatLocked}
                  onValueChange={toggleChat}
                  disabled={busy}
                  trackColor={{ true: Colors.accent }}
                />
              </View>
              {isAdmin && (
                <>
                  <View style={styles.adminDivider} />
                  <Pressable
                    onPress={clearChat}
                    disabled={busy}
                    style={({ pressed }) => [styles.adminRow, pressed && styles.adminPressed]}>
                    <View style={[styles.adminIcon, { backgroundColor: 'rgba(255,179,71,0.16)' }]}>
                      <Icon name="chat" size={18} color="#FFB347" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <AppText style={{ fontWeight: '700' }}>Xoá lịch sử trò chuyện</AppText>
                      <AppText variant="muted" style={{ fontSize: 13 }}>
                        Xoá mọi tin nhắn của nhóm với tất cả thành viên
                      </AppText>
                    </View>
                  </Pressable>
                  <View style={styles.adminDivider} />
                  <Pressable
                    onPress={deleteGroup}
                    disabled={busy}
                    style={({ pressed }) => [styles.adminRow, pressed && styles.adminPressed]}>
                    <View style={[styles.adminIcon, { backgroundColor: 'rgba(255,77,79,0.14)' }]}>
                      <Icon name="trash" size={18} color={Colors.danger} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <AppText style={{ fontWeight: '700', color: Colors.danger }}>
                        Xoá nhóm
                      </AppText>
                      <AppText variant="muted" style={{ fontSize: 13 }}>
                        Xoá nhóm và toàn bộ tin nhắn, mọi người rời nhóm
                      </AppText>
                    </View>
                  </Pressable>
                </>
              )}
            </View>
          </View>
        )}

        <Button title="Rời nhóm" variant="danger" icon="logout" onPress={leave} loading={busy} />
      </ScrollView>

      <Modal
        visible={adding}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setAdding(false)}>
        <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
          <View style={styles.header}>
            <AppText variant="heading" numberOfLines={1} style={{ flexShrink: 1 }}>
              Thêm vào {group.name}
            </AppText>
            <IconButton name="close" onPress={() => setAdding(false)} />
          </View>
          <ScrollView
            contentContainerStyle={styles.content}
            automaticallyAdjustKeyboardInsets
            keyboardShouldPersistTaps="handled">
            <FriendPicker
              friends={friends}
              selected={picked}
              onChange={setPicked}
              disabledIds={memberIds}
            />
          </ScrollView>
          <View style={{ padding: Spacing.three }}>
            <Button
              title={picked.length ? `Thêm ${picked.length} người` : 'Chọn bạn bè'}
              disabled={picked.length === 0}
              loading={busy}
              onPress={addMembers}
            />
          </View>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

function Action({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.action, pressed && { opacity: 0.7 }]}>
      <Icon name={icon} size={22} color={Colors.accent} />
      <AppText variant="caption">{label}</AppText>
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  rolePill: {
    paddingHorizontal: 10,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    backgroundColor: 'rgba(76,195,255,0.14)',
  },
  rolePillRevoke: { backgroundColor: 'rgba(255,77,79,0.12)' },
  rolePillText: { fontSize: 12, fontWeight: '700', color: '#4CC3FF' },
  safe: { ...screenColumn, backgroundColor: Colors.screen },
  center: { alignItems: 'center', justifyContent: 'center', gap: Spacing.three },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.three,
  },
  content: { padding: Spacing.three, paddingTop: 0, gap: Spacing.three },
  hero: { alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.two },
  emoji: {
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiActive: { backgroundColor: Colors.accentSoft, borderWidth: 2, borderColor: Colors.accent },
  actions: { flexDirection: 'row', gap: Spacing.two },
  action: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.one,
    paddingVertical: Spacing.three,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
  },
  section: { color: Colors.textSecondary, textTransform: 'uppercase' },
  adminCard: { backgroundColor: Colors.surface, borderRadius: Radius.md, overflow: 'hidden' },
  adminRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
  },
  adminPressed: { backgroundColor: Colors.surfaceRaised },
  adminDivider: { height: 1, backgroundColor: Colors.border, marginLeft: 64 },
  adminIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: { backgroundColor: Colors.surface, borderRadius: Radius.md, padding: Spacing.one },
  member: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: Spacing.two },
}));
