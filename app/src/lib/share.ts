import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { mediaUrl } from './api';
import type { Moment } from './types';

/**
 * Opens the system share sheet (Messages, Instagram, Save Image, ...) for a moment's
 * photo or video. The file is downloaded to the cache first: the sheet needs a local file.
 */
export async function shareMoment(moment: Moment): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Thiết bị không hỗ trợ chia sẻ');
  const url = mediaUrl(moment.imageUrl)!;
  const ext = url.split('.').pop()?.split('?')[0] ?? 'jpg';
  const target = new File(Paths.cache, `piccap-${moment.id}.${ext}`);
  const file = target.exists
    ? target
    : await File.downloadFileAsync(url, target, { idempotent: true });
  const video = moment.mediaType === 'video';
  await Sharing.shareAsync(file.uri, {
    mimeType: video ? (ext === 'mov' ? 'video/quicktime' : 'video/mp4') : 'image/jpeg',
    UTI: video ? (ext === 'mov' ? 'com.apple.quicktime-movie' : 'public.mpeg-4') : 'public.jpeg',
    dialogTitle: moment.caption ?? 'Chia sẻ khoảnh khắc',
  });
}
