import { router, type Href } from 'expo-router';

/**
 * Back, or — when there's nothing to go back to (a page opened from its address or
 * reloaded on the web, or the app restarted on it) — to the screen it belongs under.
 */
export function goBack(fallback: Href = '/') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
