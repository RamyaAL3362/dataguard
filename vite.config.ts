import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (/\/(react|react-dom|scheduler)\//.test(id)) return 'react-vendor';
          if (/\/(recharts|d3-[^/]+)\//.test(id)) return 'charts';
          if (/\/(jspdf|html2canvas|canvg|svg2pdf\.js)\//.test(id)) return 'pdf';
          if (id.includes('/@supabase/')) return 'supabase';
          if (id.includes('/papaparse/')) return 'csv';
          if (id.includes('/lucide-react/')) return 'icons';
        },
      },
    },
  },
});
