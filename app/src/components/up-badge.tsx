import { LinearGradient } from 'expo-linear-gradient';
import { Text } from 'react-native';
import { themedStyles } from '@/lib/themed-styles';

/** PicCap Up's colours. */
export const UP_GOLD = ['#FFE27A', '#FFB347'] as const;

/** "✦ Up" next to the name of someone with PicCap Up. */
export function UpBadge({ small }: { small?: boolean }) {
  return (
    <LinearGradient
      colors={UP_GOLD}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.badge, small && styles.small]}>
      <Text style={[styles.text, small && { fontSize: 9 }]}>✦ UP</Text>
    </LinearGradient>
  );
}

const styles = themedStyles(() => ({
  badge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
  small: { paddingHorizontal: 5, paddingVertical: 1 },
  text: { color: '#3B2600', fontSize: 11, fontWeight: '900', letterSpacing: 0.5 },
}));
