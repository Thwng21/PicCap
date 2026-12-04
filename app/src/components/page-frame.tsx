import { StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';

export type PageFrameProps = {
  /** The call or meet page, with its fragment. */
  uri: string;
  /** What the page posts (a JSON string). */
  onMessage: (data: string) => void;
  onError: (message: string) => void;
};

/**
 * A call or "Gặp gỡ" page from the PicCap server, full screen, with the camera and
 * microphone allowed. On phones it is a WebView (page-frame.web.tsx: an iframe).
 */
export function PageFrame({ uri, onMessage, onError }: PageFrameProps) {
  return (
    <WebView
      // ngrok's free plan shows a warning page first unless this header is sent.
      source={{ uri, headers: { 'ngrok-skip-browser-warning': '1' } }}
      style={StyleSheet.absoluteFill}
      originWhitelist={['https://*', 'http://*']}
      javaScriptEnabled
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      mediaCapturePermissionGrantType="grant"
      bounces={false}
      scrollEnabled={false}
      onMessage={(e) => onMessage(e.nativeEvent.data)}
      onError={(e) => onError(e.nativeEvent.description || 'Không mở được trang')}
      onHttpError={(e) => onError(`Máy chủ trả lỗi ${e.nativeEvent.statusCode}`)}
    />
  );
}

/** Where to open a page from the server: on phones, the HTTPS address it gave. */
export const framePageUrl = (pageUrl: string) => pageUrl;
