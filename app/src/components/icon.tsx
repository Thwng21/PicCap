import { SymbolView } from 'expo-symbols';
import type { ComponentProps } from 'react';
import { Platform, type ColorValue, type StyleProp, type ViewStyle } from 'react-native';

import { Colors } from '@/constants/theme';

type SymbolName = Exclude<ComponentProps<typeof SymbolView>['name'], string>;

/** One name per icon, mapped to SF Symbols on iOS and Material Symbols elsewhere. */
const ICONS = {
  camera: { ios: 'camera.fill', android: 'photo_camera', web: 'photo_camera' },
  addFriend: { ios: 'person.badge.plus', android: 'person_add', web: 'person_add' },
  chat: { ios: 'bubble.left.and.bubble.right.fill', android: 'forum', web: 'forum' },
  flip: {
    ios: 'arrow.triangle.2.circlepath.camera',
    android: 'cameraswitch',
    web: 'cameraswitch',
  },
  flashOn: { ios: 'bolt.fill', android: 'flash_on', web: 'flash_on' },
  flashOff: { ios: 'bolt.slash.fill', android: 'flash_off', web: 'flash_off' },
  close: { ios: 'xmark', android: 'close', web: 'close' },
  send: { ios: 'paperplane.fill', android: 'send', web: 'send' },
  back: { ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' },
  grid: { ios: 'square.grid.2x2.fill', android: 'grid_view', web: 'grid_view' },
  person: { ios: 'person.fill', android: 'person', web: 'person' },
  group: { ios: 'person.2.fill', android: 'group', web: 'group' },
  down: { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' },
  up: { ios: 'arrow.up', android: 'arrow_upward', web: 'arrow_upward' },
  logout: {
    ios: 'rectangle.portrait.and.arrow.right',
    android: 'logout',
    web: 'logout',
  },
  trash: { ios: 'trash', android: 'delete', web: 'delete' },
  check: { ios: 'checkmark', android: 'check', web: 'check' },
  search: { ios: 'magnifyingglass', android: 'search', web: 'search' },
  edit: { ios: 'pencil', android: 'edit', web: 'edit' },
  more: { ios: 'ellipsis', android: 'more_horiz', web: 'more_horiz' },
  chevronRight: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  gallery: { ios: 'photo.on.rectangle', android: 'photo_library', web: 'photo_library' },
  history: { ios: 'clock.arrow.circlepath', android: 'history', web: 'history' },
  sticker: { ios: 'face.smiling', android: 'mood', web: 'mood' },
  play: { ios: 'play.fill', android: 'play_arrow', web: 'play_arrow' },
  pause: { ios: 'pause.fill', android: 'pause', web: 'pause' },
  music: { ios: 'music.note', android: 'music_note', web: 'music_note' },
  muted: { ios: 'speaker.slash.fill', android: 'volume_off', web: 'volume_off' },
  sound: { ios: 'speaker.wave.2.fill', android: 'volume_up', web: 'volume_up' },
  video: { ios: 'video.fill', android: 'videocam', web: 'videocam' },
  share: { ios: 'square.and.arrow.up', android: 'ios_share', web: 'ios_share' },
  mic: { ios: 'mic.fill', android: 'mic', web: 'mic' },
  micOff: { ios: 'mic.slash.fill', android: 'mic_off', web: 'mic_off' },
  timer: { ios: 'timer', android: 'timer', web: 'timer' },
  burst: { ios: 'square.stack.3d.down.right.fill', android: 'burst_mode', web: 'burst_mode' },
  checkCircle: { ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' },
  reply: { ios: 'arrowshape.turn.up.left.fill', android: 'reply', web: 'reply' },
  addGroup: { ios: 'person.3.fill', android: 'group_add', web: 'group_add' },
  plus: { ios: 'plus', android: 'add', web: 'add' },
  copy: { ios: 'doc.on.doc', android: 'content_copy', web: 'content_copy' },
  eye: { ios: 'eye', android: 'visibility', web: 'visibility' },
  eyeOff: { ios: 'eye.slash', android: 'visibility_off', web: 'visibility_off' },
  lock: { ios: 'lock.fill', android: 'lock', web: 'lock' },
  mail: { ios: 'envelope.fill', android: 'mail', web: 'mail' },
  at: { ios: 'at', android: 'alternate_email', web: 'alternate_email' },
  arrowRight: { ios: 'arrow.right', android: 'arrow_forward', web: 'arrow_forward' },
  warning: {
    ios: 'exclamationmark.circle.fill',
    android: 'error',
    web: 'error',
  },
  sparkles: { ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' },
  shield: { ios: 'lock.shield.fill', android: 'shield_lock', web: 'shield_lock' },
  qr: { ios: 'qrcode', android: 'qr_code_2', web: 'qr_code_2' },
  scan: { ios: 'qrcode.viewfinder', android: 'qr_code_scanner', web: 'qr_code_scanner' },
  link: { ios: 'link', android: 'link', web: 'link' },
  videoCall: { ios: 'video.fill', android: 'video_call', web: 'video_call' },
  phoneDown: { ios: 'phone.down.fill', android: 'call_end', web: 'call_end' },
  meet: { ios: 'person.2.wave.2.fill', android: 'diversity_3', web: 'diversity_3' },
  nearby: { ios: 'location.fill', android: 'near_me', web: 'near_me' },
  globe: { ios: 'globe', android: 'public', web: 'public' },
} as const satisfies Record<string, SymbolName>;

export type IconName = keyof typeof ICONS;

export function Icon({
  name,
  size = 24,
  color = Colors.text,
  weight,
  style,
}: {
  name: IconName;
  size?: number;
  color?: ColorValue;
  /** Stroke weight (iPhone's SF Symbols; elsewhere the regular one). */
  weight?: 'regular' | 'medium' | 'semibold' | 'bold' | 'heavy';
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <SymbolView
      name={ICONS[name]}
      size={size}
      tintColor={color}
      weight={Platform.OS === 'ios' ? weight : undefined}
      style={style}
    />
  );
}
