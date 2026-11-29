import { useEffect } from 'react';
import { Keyboard, Platform } from 'react-native';
import { Easing, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

/**
 * The on-screen keyboard's height as a shared value, animated in step with the
 * keyboard itself (iOS sends its timing; Android gets a short default).
 * Built on React Native's Keyboard events, so it works in Expo Go.
 */
export function useKeyboardHeight(): SharedValue<number> {
  const height = useSharedValue(0);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => {
      height.set(
        withTiming(e.endCoordinates.height, {
          duration: e.duration || 250,
          easing: Easing.out(Easing.cubic),
        }),
      );
    });
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', (e) => {
      height.set(withTiming(0, { duration: e.duration || 220, easing: Easing.out(Easing.cubic) }));
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, [height]);
  return height;
}
