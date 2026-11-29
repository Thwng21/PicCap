import { z } from 'zod';

/**
 * A voice recording's loudness bars, sent as a multipart text field: a JSON array of
 * up to 64 numbers between 0 and 1. Missing or broken: flat bars, not an error.
 */
export const waveformField = z
  .string()
  .max(2_000)
  .optional()
  .transform((s): number[] | undefined => {
    if (!s) return undefined;
    try {
      const raw = JSON.parse(s) as unknown;
      if (!Array.isArray(raw)) return undefined;
      return raw
        .slice(0, 64)
        .map((v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0))
        .map((v) => Math.round(Math.min(1, Math.max(0, v)) * 100) / 100);
    } catch {
      return undefined;
    }
  });
