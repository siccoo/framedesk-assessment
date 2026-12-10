import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // The in-browser GraphQL executor is only needed by the mock backend; keep it in
        // its own chunk so it is easy to drop once a real API exists.
        manualChunks: (id) =>
          id.includes('node_modules/graphql/') || id.includes('node_modules/@graphql-tools/') ? 'mock-backend' : undefined,
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    restoreMocks: true,
    // Let Vite transform graphql-tools so it shares the single ESM instance of `graphql`
    // with Apollo and the app (avoids the "another module or realm" error).
    server: { deps: { inline: [/@graphql-tools/] } },
  },
});
