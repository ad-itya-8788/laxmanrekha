import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    manifest: true,
    rollupOptions: {
      input: 'src/client/app.jsx',
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('recharts') || id.includes('victory') || id.includes('d3-')) return 'charts';
          if (id.includes('motion')) return 'motion';
          if (id.includes('embla')) return 'carousel';
          if (id.includes('lucide')) return 'icons';
          if (id.includes('sonner')) return 'toast';
          if (id.includes('@inertiajs') || id.includes('react-dom') || id.includes('/react/')) return 'vendor';
          return undefined;
        },
      },
    },
  },
});
