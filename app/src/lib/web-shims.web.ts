/**
 * expo-camera's web code checks `error instanceof OverconstrainedError` when the webcam
 * won't open. Some browsers (Firefox) don't have that class, so the check itself threw
 * "OverconstrainedError is not defined" and hid the real reason. Give them one.
 */
const g = globalThis as { OverconstrainedError?: unknown };
if (typeof g.OverconstrainedError === 'undefined') {
  g.OverconstrainedError = class OverconstrainedError extends Error {
    constraint: string;
    constructor(constraint = '', message = '') {
      super(message);
      this.name = 'OverconstrainedError';
      this.constraint = constraint;
    }
  };
}

export {};
