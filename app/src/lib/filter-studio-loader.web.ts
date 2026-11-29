import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/module/web';
import { useEffect, useState } from 'react';

export type FilterStudio = typeof import('@/components/filter-studio');

let loaded: Promise<FilterStudio> | null = null;

/**
 * On web, Skia runs on CanvasKit (WebAssembly, served from public/canvaskit.wasm),
 * which must be loaded before any Skia module is evaluated.
 */
export function loadFilterStudio(): Promise<FilterStudio> {
  loaded ??= LoadSkiaWeb({ locateFile: (file: string) => `/${file}` }).then(
    () => import('@/components/filter-studio'),
  );
  return loaded;
}

export function useFilterStudio(): FilterStudio | null {
  const [studio, setStudio] = useState<FilterStudio | null>(null);
  useEffect(() => {
    let alive = true;
    loadFilterStudio()
      .then((m) => alive && setStudio(m))
      .catch((e) => console.warn('Không tải được bộ filter', e));
    return () => {
      alive = false;
    };
  }, []);
  return studio;
}
