/**
 * A Node module hook for running the app's TypeScript sources from scripts: Metro
 * resolves `./stickers-festive` to `./stickers-festive.ts`, Node needs the extension.
 * Registered by scripts that import from src/ (see render-stickers.mjs).
 */
export async function resolve(specifier, context, next) {
  try {
    return await next(specifier, context);
  } catch (error) {
    if (error?.code === 'ERR_MODULE_NOT_FOUND' && specifier.startsWith('.') && !/\.\w+$/.test(specifier)) {
      return next(`${specifier}.ts`, context);
    }
    throw error;
  }
}
