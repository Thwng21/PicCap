import { useEffect, useRef, useState, type Ref } from 'react';
import {
  Platform,
  Pressable,
  TextInput,
  View,
  type TextInputInstance,
  type TextInputProps,
  type TextStyle,
} from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { Icon, type IconName } from '@/components/icon';
import { Colors, Radius } from '@/constants/theme';
import { themedStyles } from '@/lib/themed-styles';

const HEIGHT = 60;
/** Browsers draw a focus ring on inputs; the field's own border already shows focus. */
const NO_WEB_OUTLINE = { outlineStyle: 'none' } as unknown as TextStyle;
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * A text field with a leading icon and a floating label: the label sits in the field
 * until you type, then lifts above the text. The border lights up while focused and
 * turns red on an error; password fields get a show/hide toggle, valid ones a tick.
 */
export function AuthField({
  ref,
  label,
  icon,
  value,
  error,
  hint,
  valid,
  secure,
  prefix,
  onFocus,
  onBlur,
  ...input
}: Omit<TextInputProps, 'secureTextEntry' | 'placeholder'> & {
  ref?: Ref<TextInputInstance>;
  label: string;
  icon: IconName;
  value: string;
  /** Shown in red under the field (wins over the hint). */
  error?: string | null;
  hint?: string | null;
  /** Shows a green tick at the end. */
  valid?: boolean;
  /** A password: hidden, with an eye to reveal it. */
  secure?: boolean;
  /** Fixed text before the value, e.g. "@". */
  prefix?: string;
}) {
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const inner = useRef<TextInputInstance | null>(null);
  const setRef = (node: TextInputInstance | null) => {
    inner.current = node;
    if (typeof ref === 'function') ref(node);
    else if (ref) ref.current = node;
  };
  const focus = useSharedValue(0);
  const lift = useSharedValue(value ? 1 : 0);
  const bad = useSharedValue(0);

  useEffect(() => {
    focus.set(withTiming(focused ? 1 : 0, { duration: 180 }));
    lift.set(withTiming(focused || value ? 1 : 0, { duration: 180 }));
  }, [focused, value, focus, lift]);
  useEffect(() => {
    bad.set(withTiming(error ? 1 : 0, { duration: 180 }));
  }, [error, bad]);

  const box = useAnimatedStyle(() => ({
    borderColor: interpolateColor(
      bad.get() > 0.5 ? 2 : focus.get(),
      [0, 1, 2],
      ['rgba(255,255,255,0.10)', Colors.accent, Colors.danger],
    ),
    backgroundColor: interpolateColor(
      focus.get(),
      [0, 1],
      ['rgba(255,255,255,0.05)', 'rgba(255,92,122,0.07)'],
    ),
  }));
  const labelStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(lift.get(), [0, 1], [0, -13]) },
      { scale: interpolate(lift.get(), [0, 1], [1, 0.76]) },
    ],
    color: interpolateColor(focus.get(), [0, 1], [Colors.textSecondary, Colors.accent]),
  }));
  const inputStyle = useAnimatedStyle(() => ({ opacity: lift.get() }));

  const message = error || hint;
  return (
    <View style={{ gap: 6 }}>
      <AnimatedPressable onPress={() => inner.current?.focus()} style={[styles.box, box]}>
        <Icon name={icon} size={18} color={focused ? Colors.accent : Colors.textMuted} />
        <View style={styles.middle}>
          <Animated.Text numberOfLines={1} style={[styles.label, labelStyle]}>
            {label}
          </Animated.Text>
          <Animated.View style={[styles.inputRow, inputStyle]}>
            {prefix && <Animated.Text style={styles.prefix}>{prefix}</Animated.Text>}
            <TextInput
              ref={setRef}
              value={value}
              placeholderTextColor={Colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              selectionColor={Colors.accent}
              secureTextEntry={secure && !revealed}
              onFocus={(e) => {
                setFocused(true);
                onFocus?.(e);
              }}
              onBlur={(e) => {
                setFocused(false);
                onBlur?.(e);
              }}
              style={[styles.input, Platform.OS === 'web' && NO_WEB_OUTLINE]}
              {...input}
            />
          </Animated.View>
        </View>
        {secure ? (
          <Pressable
            hitSlop={10}
            onPress={() => setRevealed((r) => !r)}
            accessibilityLabel={revealed ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}>
            <Icon name={revealed ? 'eyeOff' : 'eye'} size={18} color={Colors.textSecondary} />
          </Pressable>
        ) : (
          valid && (
            <Animated.View entering={FadeIn.springify()} exiting={FadeOut}>
              <Icon name="checkCircle" size={18} color="#43E5A0" />
            </Animated.View>
          )
        )}
      </AnimatedPressable>
      {message ? (
        <Animated.Text
          entering={FadeIn.duration(160)}
          style={[styles.message, error ? { color: Colors.danger } : null]}>
          {message}
        </Animated.Text>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() => ({
  box: {
    height: HEIGHT,
    borderRadius: Radius.md + 2,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 12,
  },
  middle: { flex: 1, height: '100%', justifyContent: 'center' },
  label: {
    position: 'absolute',
    left: 0,
    right: 0,
    fontSize: 16,
    fontWeight: '500',
    transformOrigin: 'left center',
    pointerEvents: 'none',
  },
  inputRow: { flexDirection: 'row', alignItems: 'center', marginTop: 16 },
  prefix: { color: Colors.textSecondary, fontSize: 16, fontWeight: '600', marginRight: 1 },
  input: {
    flex: 1,
    color: Colors.text,
    fontSize: 16,
    fontWeight: '600',
    paddingVertical: 0,
    height: 26,
    outlineWidth: 0,
  },
  message: { color: Colors.textMuted, fontSize: 12.5, marginLeft: 6 },
}));
