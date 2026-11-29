import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              { name: 'react-vendor', test: /node_modules[\\/](react|react-dom)[\\/]/, priority: 30 },
              { name: 'clerk-vendor', test: /node_modules[\\/]@clerk[\\/]/, priority: 25, maxSize: 400_000 },
              { name: 'motion-vendor', test: /node_modules[\\/](framer-motion|motion)[\\/]/, priority: 20 },
              // Shared UI must not pull chart implementations into the startup graph.
              { name: 'progress-charts', test: /src[\\/]components[\\/]progress[\\/](DailyDurationBarChart|WeeklyProgressCharts)\.tsx$/, priority: 22, includeDependenciesRecursively: false },
              { name: 'charts-vendor', test: /node_modules[\\/](recharts|d3|victory-vendor)[\\/]/, priority: 20 },
              { name: 'vendor', test: /node_modules[\\/]/, priority: 10, maxSize: 400_000 },
              { name: 'app-common', minShareCount: 3, minSize: 20_000, maxSize: 400_000, priority: 5 },
            ],
          },
        },
      },
    },
  };
});
