import { defineConfig } from 'vitest/config';

/** Terpisah dari uji biasa karena membutuhkan emulator Firestore. */
export default defineConfig({
  test: { include: ['tools/aturan/*.uji.mts'], fileParallelism: false },
});
