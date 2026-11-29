import { useEffect, useState } from 'react';

export type FilterStudio = typeof import('@/components/filter-studio');

let loaded: Promise<FilterStudio> | null = null;

/** Native has Skia built in, so the studio module just loads. */
export function loadFilterStudio(): Promise<FilterStudio> {
  loaded ??= import('@/components/filter-studio');
  return loaded;
}

/** The Skia-backed filter module, or null while it loads (or if it failed). */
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
