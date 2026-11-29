import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { AppText, Avatar, EmptyState, GroupAvatar, IconButton } from '@/components/ui';
import { Colors, Radius, Spacing, screenColumn } from '@/constants/theme';
import { api } from '@/lib/api';
import { useRealtime } from '@/lib/realtime';
import { timeAgo } from '@/lib/time';
import type { Conversation } from '@/lib/types';
import { conversationKey, useUnread } from '@/lib/unread';
import { goBack } from '@/lib/navigation';
import { themedStyles } from '@/lib/themed-styles';
import { PicLoader } from '@/components/pic-loader';

/** Chats with friends and with groups, most recent first. */
export default function ConversationsScreen() {
  const [items, setItems] = useState<Conversation[] | null>(null);
  /** Counts kept on the device: they change the moment a chat is opened or a message lands. */
  const unread = useUnread();

  const load = useCallback(() => {
    api
      .conversations()
      .then(setItems)
      .catch(() => setItems((l) => l ?? []));
  }, []);

  useFocusEffect(load);

  // Keep the list current while it's open.
  useRealtime((event) => {
    if (
      event.type === 'message.created' ||
      event.type === 'message.updated' ||
      event.type === 'message.deleted' ||
      event.type === 'group.updated' ||
      event.type === 'group.left' ||
      event.type === 'chat.cleared'
    )
      load();
  });

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <IconButton name="back" onPress={() => goBack('/')} />
        <AppText variant="heading">Tin nhắn</AppText>
        <IconButton name="addFriend" onPress={() => router.push('/friends')} />
      </View>

      {items === null ? (
        <PicLoader label="Đang tải tin nhắn" />
      ) : (
        <FlatList
          data={items}
          keyExtractor={conversationKey}
          contentContainerStyle={{ padding: Spacing.three, gap: Spacing.one }}
          ListHeaderComponent={
            <Pressable
              style={({ pressed }) => [styles.newGroup, pressed && { opacity: 0.8 }]}
              onPress={() => router.push('/groups/new')}>
              <View style={styles.newGroupIcon}>
                <Icon name="addGroup" size={20} color="#fff" />
              </View>
              <View style={{ flex: 1 }}>
                <AppText style={{ fontWeight: '700' }}>Tạo nhóm mới</AppText>
                <AppText variant="muted" style={{ fontSize: 13 }}>
                  Chia sẻ ảnh và trò chuyện cùng nhiều bạn
                </AppText>
              </View>
              <Icon name="chevronRight" size={16} color={Colors.textMuted} />
            </Pressable>
          }
          ListEmptyComponent={
            <EmptyState
              title="Chưa có tin nhắn"
              subtitle="Trả lời một khoảnh khắc của bạn bè, hoặc tạo nhóm để bắt đầu trò chuyện."
            />
          }
          renderItem={({ item }) => {
            const last = item.lastMessage;
            const count = unread.of(conversationKey(item));
            const preview = last
              ? `${last.fromMe ? 'Bạn: ' : last.senderName ? `${last.senderName.split(' ')[0]}: ` : ''}${last.body}`
              : `${item.kind === 'group' ? item.group.memberCount : 0} thành viên · chưa có tin nhắn`;
            return (
              <Pressable
                style={({ pressed }) => [
                  styles.row,
                  pressed && { backgroundColor: Colors.surface },
                ]}
                onPress={() =>
                  item.kind === 'dm'
                    ? router.push(`/messages/${item.friend.id}`)
                    : router.push({ pathname: '/groups/[id]/chat', params: { id: item.group.id } })
                }>
                {item.kind === 'dm' ? (
                  <Avatar user={item.friend} size={52} />
                ) : (
                  <GroupAvatar emoji={item.group.emoji} size={52} />
                )}
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText style={{ fontWeight: '700' }} numberOfLines={1}>
                    {item.kind === 'dm' ? item.friend.displayName : item.group.name}
                  </AppText>
                  <AppText
                    variant="muted"
                    numberOfLines={1}
                    style={count > 0 && { color: Colors.text, fontWeight: '600' }}>
                    {preview}
                  </AppText>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  {last && (
                    <AppText variant="muted" style={{ fontSize: 12 }}>
                      {timeAgo(last.createdAt)}
                    </AppText>
                  )}
                  {count > 0 && (
                    <View style={styles.count}>
                      <AppText style={styles.countText}>{count > 99 ? '99+' : count}</AppText>
                    </View>
                  )}
                </View>
              </Pressable>
            );
          }}
        />
      )}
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
    paddingTop: Spacing.two,
  },
  newGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    marginBottom: Spacing.two,
    borderRadius: Radius.md,
    backgroundColor: Colors.accentSoft,
  },
  newGroupIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.two,
    borderRadius: 16,
  },
  count: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: 10,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: { color: '#fff', fontSize: 11, fontWeight: '800' },
}));
