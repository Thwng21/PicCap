import Head from 'expo-router/head';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeInUp,
  FadeOutLeft,
  ZoomIn,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Aurora } from '@/components/auth/aurora';
import { LogoMark, Wordmark } from '@/components/auth/brand';
import { GradientButton } from '@/components/auth/gradient-button';
import { FloatingEmoji } from '@/components/floating-emoji';
import { Icon } from '@/components/icon';
import { Colors, Gradients, Radius, Spacing } from '@/constants/theme';
import { themedStyles } from '@/lib/themed-styles';

type Card = {
  gradient: readonly [string, string];
  emoji: string;
  name: string;
  initials: string;
  caption: string;
  time: string;
};

/** Pretend moments for the hero: what friends' photos look like landing on your screen. */
const CARDS: Card[] = [
  {
    gradient: Gradients.ocean,
    emoji: '🏖️',
    name: 'Minh',
    initials: 'M',
    caption: 'Biển gọi tên',
    time: '2 phút',
  },
  {
    gradient: Gradients.sun,
    emoji: '☕️',
    name: 'Lan',
    initials: 'L',
    caption: 'Sáng thứ hai ☀️',
    time: '5 phút',
  },
  {
    gradient: Gradients.dusk,
    emoji: '🎂',
    name: 'Hội bạn thân',
    initials: '🎉',
    caption: 'Sinh nhật Vy!',
    time: 'vừa xong',
  },
];

const FEATURES = [
  {
    icon: '📸',
    title: 'Khoảnh khắc thật, tức thì',
    body: 'Chụp một tấm — ảnh hiện ngay trên màn hình của bạn bè thân.',
  },
  {
    icon: '👯',
    title: 'Nhóm bạn riêng tư',
    body: 'Tạo nhóm, chia sẻ dòng thời gian và trò chuyện cùng nhau.',
  },
  {
    icon: '✨',
    title: 'Sticker, filter & caption',
    body: 'Trang trí ảnh, quay video ngắn và thả cảm xúc thật đáng yêu.',
  },
];

const REACTIONS = ['💛', '😍', '🔥', '😂', '👏', '🥳'];
const FEATURE_MS = 3600;

/** The first screen for someone signed out: what PicCap is, and the way in. */
export default function WelcomeScreen() {
  const { width, height } = useWindowDimensions();
  const compact = height < 720;
  const card = Math.min(width * 0.5, height * (compact ? 0.22 : 0.26), 240);

  return (
    <View style={styles.root}>
      {/* Web: the tab's title and the description search engines show. */}
      <Head>
        <title>PicCap · Chia sẻ khoảnh khắc với bạn thân</title>
        <meta
          name="description"
          content="Chụp, quay, ghi âm và gửi ngay cho bạn bè hoặc cả nhóm. Nhắn tin, gọi video và dòng thời gian kỷ niệm."
        />
      </Head>
      <Aurora />
      <SafeAreaView style={styles.safe}>
        <Animated.View entering={FadeInDown.duration(600)} style={styles.brand}>
          <LogoMark size={36} />
          <Wordmark size={26} />
        </Animated.View>

        <View style={styles.hero}>
          <Hero card={card} />
        </View>

        <View style={styles.bottom}>
          <Animated.Text
            entering={FadeInUp.delay(350).duration(700).springify().damping(16)}
            style={[styles.headline, compact && { fontSize: 32, lineHeight: 37 }]}>
            Chia sẻ khoảnh khắc{'\n'}
            <Text style={styles.headlineAccent}>với người thân yêu</Text>
          </Animated.Text>

          <Animated.View entering={FadeIn.delay(600).duration(600)}>
            <Features />
          </Animated.View>

          <Animated.View
            entering={FadeInUp.delay(750).duration(600).springify().damping(18)}
            style={styles.actions}>
            <GradientButton
              title="Bắt đầu ngay"
              icon="arrowRight"
              onPress={() => router.push('/register')}
            />
            <GradientButton
              title="Tôi đã có tài khoản"
              variant="outline"
              onPress={() => router.push('/login')}
            />
            <View style={styles.privacy}>
              <Icon name="shield" size={13} color={Colors.textMuted} />
              <Text style={styles.privacyText}>
                Riêng tư theo mặc định · chỉ bạn bè mới thấy ảnh
              </Text>
            </View>
          </Animated.View>
        </View>
      </SafeAreaView>
    </View>
  );
}

/** Three moment cards fanned out and floating, with reactions rising from the front one. */
function Hero({ card }: { card: number }) {
  const [floats, setFloats] = useState<{ id: number; emoji: string; x: number }[]>([]);
  const done = useCallback((id: number) => setFloats((f) => f.filter((x) => x.id !== id)), []);

  // Every so often a friend "reacts" to the front card.
  useEffect(() => {
    let id = 0;
    const start = setTimeout(() => {
      tick();
    }, 1400);
    let timer: ReturnType<typeof setInterval> | undefined;
    function tick() {
      timer = setInterval(() => {
        const emoji = REACTIONS[Math.floor(Math.random() * REACTIONS.length)];
        setFloats((f) => [...f, { id: ++id, emoji, x: card * (0.2 + Math.random() * 0.5) }]);
      }, 1100);
    }
    return () => {
      clearTimeout(start);
      if (timer) clearInterval(timer);
    };
  }, [card]);

  return (
    <View
      style={{
        width: card * 1.9,
        height: card * 1.45,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <MomentCard
        data={CARDS[0]}
        size={card * 0.82}
        x={-card * 0.52}
        y={-card * 0.12}
        rotate={-12}
        delay={150}
        period={4200}
      />
      <MomentCard
        data={CARDS[1]}
        size={card * 0.82}
        x={card * 0.52}
        y={-card * 0.04}
        rotate={10}
        delay={300}
        period={4800}
      />
      <MomentCard
        data={CARDS[2]}
        size={card}
        x={0}
        y={card * 0.12}
        rotate={-2}
        delay={450}
        period={3600}
        front>
        {floats.map((f) => (
          <FloatingEmoji key={f.id} id={f.id} emoji={f.emoji} x={f.x} onDone={done} />
        ))}
      </MomentCard>
      <Sparkle x={-card * 0.85} y={-card * 0.62} delay={900} />
      <Sparkle x={card * 0.88} y={card * 0.55} delay={1500} />
      <Sparkle x={card * 0.7} y={-card * 0.7} delay={2100} small />
    </View>
  );
}

function MomentCard({
  data,
  size,
  x,
  y,
  rotate,
  delay,
  period,
  front,
  children,
}: {
  data: Card;
  size: number;
  x: number;
  y: number;
  rotate: number;
  delay: number;
  /** How long one bob up and down takes. */
  period: number;
  front?: boolean;
  children?: React.ReactNode;
}) {
  const bob = useSharedValue(0);
  const pressed = useSharedValue(0);

  useEffect(() => {
    bob.set(
      withDelay(
        delay,
        withRepeat(withTiming(1, { duration: period, easing: Easing.inOut(Easing.sin) }), -1, true),
      ),
    );
  }, [bob, delay, period]);

  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: x },
      { translateY: y - 8 + bob.get() * 16 },
      { rotate: `${rotate + (bob.get() - 0.5) * 3}deg` },
      { scale: withSpring(pressed.get() ? 1.06 : 1, { damping: 12 }) },
    ],
  }));

  const r = size * 0.2;
  return (
    <Animated.View
      entering={ZoomIn.delay(delay).springify().damping(14)}
      style={[
        styles.cardWrap,
        { width: size, height: size, borderRadius: r, zIndex: front ? 2 : 1 },
      ]}>
      <Animated.View
        style={[
          styles.cardShadow,
          { flex: 1, borderRadius: r, backgroundColor: data.gradient[1] },
          style,
        ]}>
        <Pressable
          style={{ flex: 1 }}
          onPressIn={() => pressed.set(1)}
          onPressOut={() => pressed.set(0)}>
          <LinearGradient
            colors={data.gradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.card, { borderRadius: r }]}>
            <View style={styles.cardHeader}>
              <View style={styles.cardAvatar}>
                <Text style={styles.cardInitials}>{data.initials}</Text>
              </View>
              <Text style={styles.cardName} numberOfLines={1}>
                {data.name}
              </Text>
              <Text style={styles.cardTime}>{data.time}</Text>
            </View>
            <Text style={{ fontSize: size * 0.34, textAlign: 'center' }}>{data.emoji}</Text>
            <View style={styles.cardCaption}>
              <Text
                style={[styles.cardCaptionText, { fontSize: Math.max(11, size * 0.065) }]}
                numberOfLines={1}>
                {data.caption}
              </Text>
            </View>
          </LinearGradient>
        </Pressable>
        {children}
      </Animated.View>
    </Animated.View>
  );
}

/** A four-point star that twinkles. */
function Sparkle({ x, y, delay, small }: { x: number; y: number; delay: number; small?: boolean }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(
      withDelay(
        delay,
        withRepeat(
          withSequence(
            withTiming(1, { duration: 700, easing: Easing.out(Easing.quad) }),
            withTiming(0, { duration: 900, easing: Easing.in(Easing.quad) }),
            withTiming(0, { duration: 1200 }),
          ),
          -1,
        ),
      ),
    );
  }, [t, delay]);
  const style = useAnimatedStyle(() => ({
    opacity: t.get(),
    transform: [
      { translateX: x },
      { translateY: y },
      { scale: 0.4 + t.get() * 0.8 },
      { rotate: `${t.get() * 90}deg` },
    ],
  }));
  return (
    <Animated.Text style={[styles.sparkle, { fontSize: small ? 14 : 22 }, style]}>✦</Animated.Text>
  );
}

/** The three things PicCap does, taking turns, with dots to jump between them. */
function Features() {
  const [index, setIndex] = useState(0);
  // Bumped on a tap, so the timer starts over and doesn't skip right after.
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setIndex((i) => (i + 1) % FEATURES.length), FEATURE_MS);
    return () => clearInterval(t);
  }, [nonce]);

  const f = FEATURES[index];
  return (
    <View style={{ gap: Spacing.three }}>
      <View style={styles.featureBox}>
        <Animated.View
          key={index}
          entering={FadeInDown.duration(380)}
          exiting={FadeOutLeft.duration(200)}
          style={styles.feature}>
          <View style={styles.featureIcon}>
            <Text style={{ fontSize: 22 }}>{f.icon}</Text>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.featureTitle}>{f.title}</Text>
            <Text style={styles.featureBody}>{f.body}</Text>
          </View>
        </Animated.View>
      </View>
      <View style={styles.dots}>
        {FEATURES.map((_, i) => (
          <Pressable
            key={i}
            hitSlop={8}
            accessibilityLabel={`Tính năng ${i + 1}`}
            onPress={() => {
              setIndex(i);
              setNonce((n) => n + 1);
            }}>
            <Dot active={i === index} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function Dot({ active }: { active: boolean }) {
  const style = useAnimatedStyle(() => ({
    width: withTiming(active ? 24 : 7, { duration: 300 }),
    backgroundColor: withTiming(active ? Colors.accent : 'rgba(255,255,255,0.25)', {
      duration: 300,
    }),
  }));
  return <Animated.View style={[styles.dot, style]} />;
}

const styles = themedStyles(() => ({
  root: { flex: 1, backgroundColor: Colors.background },
  safe: { flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center' },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two + 2,
    paddingTop: Spacing.two,
  },
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  bottom: { paddingHorizontal: Spacing.four, paddingBottom: Spacing.three, gap: Spacing.four },
  headline: {
    color: Colors.text,
    fontSize: 36,
    lineHeight: 41,
    fontWeight: '800',
    letterSpacing: -1,
  },
  headlineAccent: { color: Colors.accent },
  actions: { gap: Spacing.three - 4 },
  privacy: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: Spacing.one,
  },
  privacyText: { color: Colors.textMuted, fontSize: 12 },
  cardWrap: { position: 'absolute' },
  cardShadow: {
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 14 },
    elevation: 10,
  },
  card: {
    flex: 1,
    padding: 10,
    justifyContent: 'space-between',
    borderWidth: 2.5,
    borderColor: 'rgba(255,255,255,0.85)',
    overflow: 'hidden',
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  cardAvatar: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardInitials: { color: '#fff', fontSize: 10, fontWeight: '800' },
  cardName: { flex: 1, color: '#fff', fontSize: 11, fontWeight: '700' },
  cardTime: { color: 'rgba(255,255,255,0.8)', fontSize: 10, fontWeight: '600' },
  cardCaption: {
    alignSelf: 'center',
    maxWidth: '100%',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  cardCaptionText: { color: '#fff', fontWeight: '700' },
  sparkle: { position: 'absolute', color: '#FFE8A3' },
  featureBox: { height: 64, justifyContent: 'center' },
  feature: {
    ...StyleSheet.absoluteFill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  featureIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureTitle: { color: Colors.text, fontSize: 16, fontWeight: '700' },
  featureBody: { color: Colors.textSecondary, fontSize: 14, lineHeight: 19 },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { height: 7, borderRadius: 4 },
}));
