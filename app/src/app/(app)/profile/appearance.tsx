import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { SettingsHeader } from '@/components/settings';
import { ThemeBackdrop } from '@/components/theme-backdrop';
import { Colors, Radius, Spacing, Theme, applyTheme } from '@/constants/theme';
import {
  ACCENTS,
  BACKGROUNDS,
  DEFAULT_THEME,
  PATTERN_GROUPS,
  PATTERNS,
  PRESETS,
  mix,
  withAlpha,
  type PatternGroup,
  type ThemeChoice,
} from '@/constants/themes';
import { writeTheme } from '@/lib/theme-store';
import { themedStyles } from '@/lib/themed-styles';

const same = (a: ThemeChoice, b: ThemeChoice) =>
  a.background === b.background && a.accent === b.accent && a.pattern === b.pattern;

const nameOf = (t: ThemeChoice) =>
  PRESETS.find((p) => same(p, t))?.name ??
  `${BACKGROUNDS.find((b) => b.id === t.background)?.name} · ${PATTERNS.find((p) => p.id === t.pattern)?.name}`;

/**
 * The app's look: 24 ready-made sets (holidays, seasons, cute ones), or your own mix of
 * background, pattern and accent. The whole screen shows the choice as you tap, with a
 * preview of the home screen fixed on top; "Áp dụng" saves it and restarts the app.
 */
export default function AppearanceScreen() {
  const [draft, setDraft] = useState<ThemeChoice>(Theme);
  const [group, setGroup] = useState<PatternGroup | 'all'>('all');
  const [applying, setApplying] = useState(false);
  const changed = !same(draft, Theme);
  // Cards on the page take the draft's colours, so they look as they will.
  const surface = withAlpha(mix(draft.background, '#FFFFFF', 0.07), 0.88);

  function pick(change: Partial<ThemeChoice>) {
    if (Platform.OS !== 'web') void Haptics.selectionAsync();
    setDraft((d) => ({ ...d, ...change }));
  }

  /** Both what's in use and what's being looked at are PicCap's own look already. */
  const isDefault = same(Theme, DEFAULT_THEME) && same(draft, DEFAULT_THEME);

  /** Straight back to PicCap's own look, applied at once. */
  function resetToDefault() {
    setDraft(DEFAULT_THEME);
    void apply(DEFAULT_THEME);
  }

  /** Saves it and switches the whole app over at once: no restart. */
  async function apply(choice = draft) {
    setApplying(true);
    await writeTheme(choice);
    if (Platform.OS !== 'web')
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    applyTheme(choice);
    // Every screen is drawn again; come back here to see it.
    setTimeout(() => router.navigate('/profile/appearance'), 60);
  }

  const presets = PRESETS.filter((p) => group === 'all' || p.group === group);

  return (
    <View style={styles.root}>
      {/* The page itself in the chosen look, patterns moving and all. */}
      <ThemeBackdrop theme={draft} />
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <SettingsHeader title="Giao diện" />

        {/* Fixed on top while the choices scroll under it. */}
        <View style={styles.previewRow}>
          <Preview theme={draft} />
          <View style={{ flex: 1, gap: Spacing.two }}>
            <Text style={styles.previewLabel}>Đang xem</Text>
            <Animated.Text key={nameOf(draft)} entering={FadeIn} style={styles.previewName}>
              {nameOf(draft)}
            </Animated.Text>
            <View style={styles.previewChips}>
              <Chip
                color={draft.background}
                label={BACKGROUNDS.find((b) => b.id === draft.background)?.name}
              />
              <Chip color={draft.accent} label={ACCENTS.find((a) => a.id === draft.accent)?.name} />
            </View>
            {!changed && <Text style={[styles.inUse, { color: draft.accent }]}>✓ Đang dùng</Text>}
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filters}>
            {[{ id: 'all' as const, name: 'Tất cả' }, ...PATTERN_GROUPS].map((g) => {
              const on = group === g.id;
              return (
                <Pressable
                  key={g.id}
                  onPress={() => setGroup(g.id)}
                  style={[styles.filter, { backgroundColor: on ? draft.accent : surface }]}>
                  <Text style={[styles.filterText, on && { color: '#fff' }]}>{g.name}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <Section title={`Bộ giao diện (${presets.length})`}>
            <View style={styles.grid}>
              {presets.map((p, i) => {
                const on = same(p, draft);
                return (
                  <Animated.View
                    key={p.id}
                    entering={FadeInDown.delay(Math.min(i, 8) * 30).duration(260)}
                    style={styles.tileWrap}>
                    <Pressable
                      onPress={() =>
                        pick({ background: p.background, accent: p.accent, pattern: p.pattern })
                      }
                      style={[
                        styles.tile,
                        { backgroundColor: surface, borderColor: on ? p.accent : 'transparent' },
                      ]}>
                      <View style={styles.tileArt}>
                        <ThemeBackdrop theme={p} still />
                        <View style={[styles.tileAccent, { backgroundColor: p.accent }]} />
                        {on && (
                          <View style={[styles.tileCheck, { backgroundColor: p.accent }]}>
                            <Icon name="check" size={11} color="#fff" />
                          </View>
                        )}
                      </View>
                      <Text style={styles.tileName} numberOfLines={1}>
                        {p.name}
                      </Text>
                    </Pressable>
                  </Animated.View>
                );
              })}
            </View>
          </Section>

          <Text style={styles.mixTitle}>Tự phối</Text>

          <Section title="Màu nền">
            <View style={styles.swatches}>
              {BACKGROUNDS.map((b) => {
                const on = draft.background === b.id;
                return (
                  <Pressable
                    key={b.id}
                    onPress={() => pick({ background: b.id })}
                    style={styles.swatchItem}>
                    <View style={[styles.swatchRing, on && { borderColor: draft.accent }]}>
                      <View
                        style={[
                          styles.swatch,
                          { backgroundColor: b.id, borderColor: mix(b.id, '#FFFFFF', 0.25) },
                        ]}>
                        {on && <Icon name="check" size={15} color="#fff" />}
                      </View>
                    </View>
                    <Text style={styles.swatchName} numberOfLines={1}>
                      {b.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </Section>

          <Section title="Hoạ tiết">
            {PATTERN_GROUPS.map((g) => (
              <View key={g.id} style={{ gap: Spacing.two }}>
                <Text style={styles.groupName}>{g.name}</Text>
                <View style={styles.grid}>
                  {PATTERNS.filter((p) => p.group === g.id).map((p) => {
                    const on = draft.pattern === p.id;
                    return (
                      <View key={p.id} style={styles.tileWrap}>
                        <Pressable
                          onPress={() => pick({ pattern: p.id })}
                          style={[
                            styles.tile,
                            {
                              backgroundColor: surface,
                              borderColor: on ? draft.accent : 'transparent',
                            },
                          ]}>
                          <View style={styles.tileArt}>
                            <ThemeBackdrop theme={{ ...draft, pattern: p.id }} still />
                            {on && (
                              <View style={[styles.tileCheck, { backgroundColor: draft.accent }]}>
                                <Icon name="check" size={11} color="#fff" />
                              </View>
                            )}
                          </View>
                          <Text style={styles.tileName} numberOfLines={1}>
                            {p.name}
                          </Text>
                          <Text style={styles.tileDetail} numberOfLines={1}>
                            {p.detail}
                          </Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              </View>
            ))}
          </Section>

          <Section title="Màu nhấn">
            <View style={styles.swatches}>
              {ACCENTS.map((a) => {
                const on = draft.accent === a.id;
                return (
                  <Pressable
                    key={a.id}
                    onPress={() => pick({ accent: a.id })}
                    style={styles.swatchItem}>
                    <View style={[styles.swatchRing, on && { borderColor: a.id }]}>
                      <View style={[styles.swatch, { backgroundColor: a.id, borderColor: a.id }]}>
                        {on && <Icon name="check" size={15} color="#fff" />}
                      </View>
                    </View>
                    <Text style={styles.swatchName} numberOfLines={1}>
                      {a.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </Section>
        </ScrollView>

        {/* Fixed at the bottom. */}
        <View style={[styles.footer, { backgroundColor: withAlpha(draft.background, 0.92) }]}>
          {/* Back to PicCap's own look in one tap. */}
          <Pressable
            onPress={resetToDefault}
            disabled={isDefault || applying}
            style={({ pressed }) => [
              styles.reset,
              { opacity: isDefault ? 0.4 : pressed ? 0.75 : 1 },
            ]}>
            <Icon name="history" size={16} color="#fff" />
            <Text style={styles.resetText}>Mặc định</Text>
          </Pressable>
          <Pressable
            disabled={!changed || applying}
            onPress={() => apply()}
            style={({ pressed }) => [
              styles.apply,
              { opacity: !changed ? 0.45 : pressed ? 0.85 : 1 },
            ]}>
            <LinearGradient
              colors={[draft.accent, mix(draft.accent, '#FFB35C', 0.4)]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={StyleSheet.absoluteFill}
            />
            {applying ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.applyText}>
                {changed ? 'Áp dụng giao diện' : 'Đang dùng giao diện này'}
              </Text>
            )}
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: Spacing.two + 4 }}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function Chip({ color, label }: { color: string; label?: string }) {
  return (
    <View style={styles.chip}>
      <View style={[styles.chipDot, { backgroundColor: color }]} />
      <Text style={styles.chipText}>{label}</Text>
    </View>
  );
}

/** A little phone showing the home screen in the chosen look. */
function Preview({ theme }: { theme: ThemeChoice }) {
  const surface = mix(theme.background, '#FFFFFF', 0.08);
  return (
    <View style={styles.phone}>
      <ThemeBackdrop theme={theme} />
      <View style={styles.phoneTop}>
        <View style={[styles.phoneMe, { borderColor: theme.accent }]} />
        <View
          style={[styles.phonePill, { backgroundColor: mix(theme.background, '#FFFFFF', 0.13) }]}
        />
      </View>
      <View style={styles.phonePhoto}>
        <LinearGradient
          colors={['#3DD5F3', '#6B7BFF']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <Text style={{ fontSize: 26 }}>🏖️</Text>
      </View>
      <View style={[styles.phoneReply, { backgroundColor: surface }]} />
      <View style={styles.phoneBar}>
        <Text style={{ fontSize: 9 }}>😍😂🔥</Text>
        <View style={[styles.phoneSend, { backgroundColor: theme.accent }]} />
      </View>
    </View>
  );
}

const styles = themedStyles(() => ({
  root: { flex: 1, backgroundColor: Colors.background },
  safe: { flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center' },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    marginHorizontal: Spacing.three,
    marginBottom: Spacing.two,
    padding: Spacing.three - 4,
    borderRadius: Radius.lg,
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  previewLabel: {
    color: Colors.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  previewName: { color: '#fff', fontSize: 20, fontWeight: '800' },
  previewChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  inUse: { fontSize: 12, fontWeight: '800' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  chipDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.4)',
  },
  chipText: { color: '#fff', fontSize: 11, fontWeight: '600' },
  phone: {
    width: 92,
    height: 168,
    borderRadius: 20,
    overflow: 'hidden',
    alignItems: 'center',
    paddingTop: 10,
    gap: 7,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  phoneTop: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  phoneMe: { width: 10, height: 10, borderRadius: 5, borderWidth: 1.5, backgroundColor: '#2C2C36' },
  phonePill: { width: 34, height: 10, borderRadius: 5 },
  phonePhoto: {
    width: 70,
    height: 70,
    borderRadius: 18,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  phoneReply: { width: 70, height: 12, borderRadius: 6 },
  phoneBar: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  phoneSend: { width: 10, height: 10, borderRadius: 5 },
  content: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.five, gap: Spacing.four },
  filters: { gap: Spacing.two, paddingTop: Spacing.two },
  filter: { paddingHorizontal: Spacing.three, paddingVertical: 8, borderRadius: 999 },
  filterText: { color: Colors.textSecondary, fontWeight: '700', fontSize: 13 },
  sectionTitle: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginLeft: Spacing.one,
  },
  mixTitle: { color: '#fff', fontSize: 20, fontWeight: '800', marginTop: Spacing.two },
  groupName: { color: Colors.textMuted, fontSize: 12, fontWeight: '700', marginLeft: Spacing.one },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 },
  tileWrap: { width: '33.333%', padding: 4 },
  tile: { padding: 5, paddingBottom: 8, borderRadius: Radius.md, borderWidth: 2, gap: 2 },
  tileArt: { height: 92, borderRadius: Radius.sm, overflow: 'hidden', marginBottom: 4 },
  tileAccent: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.7)',
  },
  tileCheck: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileName: { color: '#fff', fontSize: 12.5, fontWeight: '700', paddingHorizontal: 2 },
  tileDetail: { color: Colors.textMuted, fontSize: 10, paddingHorizontal: 2 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', rowGap: Spacing.three },
  swatchItem: { width: '25%', alignItems: 'center', gap: 6 },
  swatchRing: { padding: 3, borderRadius: 30, borderWidth: 2, borderColor: 'transparent' },
  swatch: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchName: {
    color: Colors.textSecondary,
    fontSize: 11.5,
    fontWeight: '600',
    textAlign: 'center',
  },
  reset: {
    height: 54,
    paddingHorizontal: Spacing.three + 2,
    borderRadius: Radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  resetText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three - 4,
    paddingBottom: Spacing.two,
    gap: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  apply: {
    flex: 1,
    height: 54,
    borderRadius: Radius.pill,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyText: { color: '#fff', fontSize: 17, fontWeight: '700' },
}));
