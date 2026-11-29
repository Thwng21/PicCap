import { Redirect } from 'expo-router';

/**
 * Where Google / Facebook sign-in returns to. The browser sheet that started it reads
 * the result; if the link still opens the app (some Android browsers), go back.
 */
export default function OAuthReturn() {
  return <Redirect href="/login" />;
}
