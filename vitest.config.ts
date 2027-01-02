import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify('1.0.0') },
  test: {
    // Node punya localStorage sendiri yang menutupi milik jsdom.
    execArgv: ['--no-experimental-webstorage'],
    include: ['src/**/*.test.{ts,tsx}', 'tools/**/*.test.mts'],
    restoreMocks: true,
  },
});
