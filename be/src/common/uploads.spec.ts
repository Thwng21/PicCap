import { sniffMedia } from './uploads.js';

const ftyp = (brand: string) => Buffer.from(`\0\0\0\x18ftyp${brand}`, 'binary');

describe('sniffMedia', () => {
  it('recognises photos by their first bytes, whatever the client called them', () => {
    expect(sniffMedia(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]))).toEqual({
      kind: 'photo',
      ext: 'jpg',
    });
    expect(
      sniffMedia(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    ).toEqual({
      kind: 'photo',
      ext: 'png',
    });
    expect(sniffMedia(Buffer.from('RIFF\0\0\0\0WEBPVP8 ', 'ascii'))).toEqual({
      kind: 'photo',
      ext: 'webp',
    });
    expect(sniffMedia(ftyp('heic'))).toEqual({ kind: 'photo', ext: 'heic' });
  });

  it('tells videos from HEIC photos by the ftyp brand', () => {
    expect(sniffMedia(ftyp('qt  '))).toEqual({ kind: 'video', ext: 'mov' });
    expect(sniffMedia(ftyp('isom'))).toEqual({ kind: 'video', ext: 'mp4' });
    expect(sniffMedia(ftyp('mp42'))).toEqual({ kind: 'video', ext: 'mp4' });
  });

  it('rejects anything else', () => {
    expect(sniffMedia(Buffer.from('<html>hello</html>'))).toBeNull();
    expect(sniffMedia(Buffer.alloc(0))).toBeNull();
  });
});
