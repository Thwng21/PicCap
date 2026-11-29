/** On web the image is a blob: or data: URL, which fetch turns into a Blob. */
export async function imagePart(uri: string): Promise<Blob> {
  return (await fetch(uri)).blob();
}

export async function videoPart(uri: string): Promise<Blob> {
  return (await fetch(uri)).blob();
}

/** Nothing to clean up on web: images there are blob: or data: URLs. */
export function deleteTempFile(_uri: string) {}
