import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type ScrollViewInstance,
  type TextInputInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors, Radius, Spacing } from '@/constants/theme';
import { EMOJI_GROUPS } from '@/lib/reactions';
import { AppText, IconButton } from './ui';
import { themedStyles } from '@/lib/themed-styles';

const COLUMNS = 8;
/** The first emoji in a string (what the keyboard's emoji key types). */
const firstEmoji = (s: string) =>
  s.match(/\p{Extended_Pictographic}(️|‍\p{Extended_Pictographic}|\p{Emoji_Modifier})*/u)?.[0];

/**
 * The "+" sheet: every common emoji by group, the ones you used lately on top, and a
 * field for any other emoji from the keyboard.
 */
export function EmojiPicker({
  visible,
  recent,
  onPick,
  onClose,
}: {
  visible: boolean;
  recent: string[];
  onPick: (emoji: string) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [tab, setTab] = useState(0);
  const [typed, setTyped] = useState('');
  const input = useRef<TextInputInstance>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const offsets = useRef<number[]>([]);
  const cell = Math.floor((Math.min(width, 640) - Spacing.three * 2) / COLUMNS);

  const groups = recent.length
    ? [{ title: 'Đã dùng gần đây', icon: '🕘', emojis: recent }, ...EMOJI_GROUPS]
    : EMOJI_GROUPS;

  function pick(emoji: string) {
    setTyped('');
    onPick(emoji);
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {/* The sheet rises with the keyboard, so what you type stays in sight. */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            { height: Math.min(height * 0.62, 560), paddingBottom: insets.bottom + Spacing.two },
          ]}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <AppText variant="heading">Chọn cảm xúc</AppText>
            <IconButton name="close" size={18} onPress={onClose} />
          </View>

          <Pressable style={styles.typeRow} onPress={() => input.current?.focus()}>
            <TextInput
              ref={input}
              value={typed}
              onChangeText={(v) => {
                const e = firstEmoji(v);
                if (e) pick(e);
                else setTyped('');
              }}
              placeholder="Hoặc gõ emoji bất kỳ từ bàn phím 🙂"
              placeholderTextColor={Colors.textMuted}
              style={styles.typeInput}
            />
          </Pressable>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flexGrow: 0 }}
            contentContainerStyle={styles.tabs}>
            {groups.map((g, i) => (
              <Pressable
                key={g.title}
                accessibilityLabel={g.title}
                onPress={() => {
                  setTab(i);
                  scroll.current?.scrollTo({ y: offsets.current[i] ?? 0, animated: true });
                }}
                style={[styles.tab, tab === i && styles.tabActive]}>
                <Text style={{ fontSize: 20 }}>{g.icon}</Text>
              </Pressable>
            ))}
          </ScrollView>

          <ScrollView
            ref={scroll}
            contentContainerStyle={{
              paddingHorizontal: Spacing.three,
              paddingBottom: Spacing.four,
            }}
            onScroll={(e) => {
              const y = e.nativeEvent.contentOffset.y + 8;
              let i = 0;
              offsets.current.forEach((o, j) => {
                if (y >= o) i = j;
              });
              if (i !== tab) setTab(i);
            }}
            scrollEventThrottle={64}>
            {groups.map((g, i) => (
              <View
                key={g.title}
                onLayout={(e) => {
                  offsets.current[i] = e.nativeEvent.layout.y;
                }}>
                <AppText variant="caption" style={styles.groupTitle}>
                  {g.title}
                </AppText>
                <View style={styles.grid}>
                  {g.emojis.map((emoji) => (
                    <Pressable
                      key={emoji}
                      onPress={() => pick(emoji)}
                      style={({ pressed }) => [
                        { width: cell, height: cell },
                        styles.cell,
                        pressed && styles.cellPressed,
                      ]}>
                      <Text style={{ fontSize: cell * 0.62 }}>{emoji}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ))}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = themedStyles(() => ({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    // Shrinks rather than slide off the top when the keyboard is up.
    flexShrink: 1,
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: Colors.border,
    marginTop: Spacing.two,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  typeRow: {
    marginHorizontal: Spacing.three,
    height: 44,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surfaceRaised,
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
  },
  typeInput: { color: Colors.text, fontSize: 15, height: '100%' },
  tabs: { paddingHorizontal: Spacing.three, gap: Spacing.one, paddingVertical: Spacing.two },
  tab: {
    width: 42,
    height: 38,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabActive: { backgroundColor: Colors.accentSoft },
  groupTitle: {
    color: Colors.textSecondary,
    marginTop: Spacing.two,
    marginBottom: Spacing.one,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { alignItems: 'center', justifyContent: 'center', borderRadius: Radius.sm },
  cellPressed: { backgroundColor: Colors.surfaceRaised, transform: [{ scale: 1.2 }] },
}));
