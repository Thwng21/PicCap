import { useEffect, useRef } from 'react';

import { API_URL } from '@/lib/api';
import type { PageFrameProps } from './page-frame';

/**
 * The web app's version of PageFrame: an iframe allowed to use the camera and
 * microphone. The page posts to its parent window instead of a WebView.
 */
export function PageFrame({ uri, onMessage }: PageFrameProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const latest = useRef(onMessage);
  useEffect(() => {
    latest.current = onMessage;
  });

  useEffect(() => {
    const origin = new URL(uri).origin;
    const listen = (e: MessageEvent) => {
      if (e.origin !== origin || e.source !== frame.current?.contentWindow) return;
      if (typeof e.data === 'string') latest.current(e.data);
    };
    window.addEventListener('message', listen);
    return () => window.removeEventListener('message', listen);
  }, [uri]);

  return (
    <iframe
      ref={frame}
      src={uri}
      title="PicCap"
      allow="camera; microphone; autoplay; fullscreen"
      // In the flow, filling its parent: never spills under the laptop sidebar.
      style={{ flex: 1, display: 'block', width: '100%', height: '100%', minHeight: 0, border: 0 }}
    />
  );
}

/**
 * In a browser the API itself is fine when it is on this machine or on HTTPS: it skips
 * the tunnel (whose free ngrok plan puts a warning page in front of an iframe).
 */
export const framePageUrl = (pageUrl: string) => {
  const direct =
    /^https:\/\//i.test(API_URL) || /^http:\/\/(localhost|127\.0\.0\.1)[:/]/i.test(API_URL);
  return direct ? `${API_URL}${new URL(pageUrl).pathname}` : pageUrl;
};
