import { mediaUrl } from './api';
import type { Moment } from './types';

/** The Web Share API with the file where the browser allows it, otherwise a download. */
export async function shareMoment(moment: Moment): Promise<void> {
  const url = mediaUrl(moment.imageUrl)!;
  const name = url.split('/').pop() ?? 'piccap.jpg';
  const blob = await (await fetch(url)).blob();
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: moment.caption ?? 'PicCap' });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}
