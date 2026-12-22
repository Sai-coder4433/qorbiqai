import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';

/**
 * Emits a zero-leakage conditional modulepreload snippet so `/` immediately
 * fetches LandingPage in parallel with the entry chunk, and `/r/:code`
 * immediately fetches CustomerReviewPage — keeping both routes completely isolated.
 */
function routeIsolatedPreloadPlugin(): Plugin {
  return {
    name: 'route-isolated-preload',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const bundle = ctx.bundle;
        if (!bundle) return html;
        let landingChunk = '';
        let qrChunk = '';
        for (const [fileName, output] of Object.entries(bundle)) {
          if (output.type !== 'chunk') continue;
          if (fileName.startsWith('assets/LandingPage-')) landingChunk = '/' + fileName;
          if (fileName.startsWith('assets/CustomerReviewPage-')) qrChunk = '/' + fileName;
        }
        if (!landingChunk && !qrChunk) return html;
        const snippet = `<script>(function(){var p=location.pathname,h='';if(p==='/'){h=${JSON.stringify(landingChunk)};}else if(p.indexOf('/r/')===0||p.indexOf('/review/')===0){h=${JSON.stringify(qrChunk)};}if(h){var l=document.createElement('link');l.rel='modulepreload';l.href=h;document.head.appendChild(l);}})();</script>`;
        return html.replace('</head>', `    ${snippet}\n  </head>`);
      },
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), routeIsolatedPreloadPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: {
        ignored: [
          '**/.fresh_test_data.json',
          '**/.fresh_test_data.json/**',
          '**/.data/**',
          '**/*.json'
        ]
      }
    },
  };
});
