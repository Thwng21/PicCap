import { File } from 'expo-file-system';

/**
 * A local file:// image as a form part. SDK 58's global fetch (expo/fetch) can't send
 * React Native's `{ uri, name, type }` parts, but an expo-file-system File is a Blob it reads.
 */
export async function imagePart(uri: string): Promise<Blob> {
  return new File(uri);
}

/** Same for a recorded video. */
export async function videoPart(uri: string): Promise<Blob> {
  return new File(uri);
}

/** Deletes a temporary file (best effort). */
export function deleteTempFile(uri: string) {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {}
}
