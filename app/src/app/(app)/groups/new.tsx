import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SheetBackdrop } from '@/components/sheet-backdrop';
import { FriendPicker } from '@/components/friend-picker';
import { AppText, Button, Field, GroupAvatar, IconButton } from '@/components/ui';
import { Colors, Radius, Spacing, screenColumn } from '@/constants/theme';
import { api } from '@/lib/api';
import { GROUP_EMOJIS } from '@/lib/groups';
import type { User } from '@/lib/types';
import { goBack } from '@/lib/navigation';
import { themedStyles } from '@/lib/themed-styles';

/**
 * Make a group: a name, an emoji, and which friends are in it. `?with=<friendId>`
 * starts with that friend ticked. Once made, its chat opens.
 */
export default function NewGroupScreen() {
  const params = useLocalSearchParams<{ with?: string }>();
  const [friends, setFriends] = useState<User[]>([]);
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState(GROUP_EMOJIS[0]);
  const [selected, setSelected] = useState<string[]>(params.with ? [params.with] : []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .friends()
      .then(setFriends)
      .catch((e) => setError((e as Error).message));
  }, []);

  // A name from the first few members until you type one.
  const suggested = friends
    .filter((f) => selected.includes(f.id))
    .slice(0, 3)
    .map((f) => f.displayName.split(' ')[0])
    .join(', ');
  const finalName = name.trim() || suggested;

  async function create() {
    if (!finalName || selected.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const g = await api.createGroup({ name: finalName.slice(0, 40), emoji, memberIds: selected });
      router.replace({ pathname: '/groups/[id]/chat', params: { id: g.id } });
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <SheetBackdrop />
      <View style={styles.header}>
        <AppText variant="title" style={{ fontSize: 24 }}>
          Tạo nhóm
        </AppText>
        <IconButton name="close" onPress={() => goBack('/friends')} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive">
        <View style={styles.identity}>
          <GroupAvatar emoji={emoji} size={72} />
          <View style={{ flex: 1 }}>
            <Field
              placeholder={suggested || 'Tên nhóm'}
              value={name}
              onChangeText={setName}
              maxLength={250}
              autoCapitalize="sentences"
            />
          </View>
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

        <AppText variant="caption" style={styles.section}>
          Thêm bạn bè ({selected.length})
        </AppText>
        <FriendPicker friends={friends} selected={selected} onChange={setSelected} />
      </ScrollView>

      <View style={styles.footer}>
        {error && <AppText style={{ color: Colors.danger }}>{error}</AppText>}
        <Button
          title={selected.length ? `Tạo nhóm với ${selected.length} người` : 'Chọn ít nhất 1 bạn'}
          icon="addGroup"
          disabled={!finalName || selected.length === 0}
          loading={busy}
          onPress={create}
        />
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
    padding: Spacing.three,
  },
  content: { padding: Spacing.three, paddingTop: 0, gap: Spacing.three },
  identity: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  emoji: {
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiActive: { backgroundColor: Colors.accentSoft, borderWidth: 2, borderColor: Colors.accent },
  section: { color: Colors.textSecondary, textTransform: 'uppercase', marginTop: Spacing.two },
  footer: { padding: Spacing.three, gap: Spacing.two },
}));
