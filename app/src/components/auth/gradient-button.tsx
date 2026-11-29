import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { Icon, type IconName } from '@/components/icon';
import { Colors, Gradients, Radius } from '@/constants/theme';
import { themedStyles } from '@/lib/themed-styles';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * The big call-to-action: brand gradient (or a glassy outline), squashes a little
 * under the finger with a light tap of haptics.
 */
export function GradientButton({
  title,
  onPress,
  loading,
  disabled,
  icon,
  variant = 'primary',
  style,
}: {
  title: string;
  onPress?: () => void;
  loading?: boolean;
  disabled?: boolean;
  /** Shown after the title. */
  icon?: IconName;
  variant?: 'primary' | 'outline';
  style?: StyleProp<ViewStyle>;
}) {
  const pressed = useSharedValue(0);
  const scale = useAnimatedStyle(() => ({
    transform: [{ scale: withSpring(pressed.get() ? 0.97 : 1, { damping: 15, stiffness: 400 }) }],
  }));
  const primary = variant === 'primary';
  const off = disabled || loading;

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPressIn={() => pressed.set(1)}
      onPressOut={() => pressed.set(0)}
      onPress={() => {
        if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress?.();
      }}
      style={[
        styles.base,
        primary ? styles.shadow : styles.outline,
        disabled && { opacity: 0.45 },
        scale,
        style,
      ]}>
      {primary && (
        <LinearGradient
          colors={Gradients.brand}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={[StyleSheet.absoluteFill, { borderRadius: Radius.pill }]}
        />
      )}
      {loading ? (
        <ActivityIndicator color="#fff" />
      ) : (
        <View style={styles.row}>
          <Text style={styles.text}>{title}</Text>
          {icon && <Icon name={icon} size={17} color="#fff" />}
        </View>
      )}
    </AnimatedPressable>
  );
}

const styles = themedStyles(() => ({
  base: {
    height: 56,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  shadow: {
    shadowColor: '#FF5C7A',
    shadowOpacity: 0.45,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  outline: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  text: { color: Colors.text, fontSize: 17, fontWeight: '700', letterSpacing: 0.2 },
}));
