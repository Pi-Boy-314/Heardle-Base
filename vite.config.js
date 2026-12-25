import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import { buildChecks, songsFeed } from './build-checks.js'
import { feedbackHere } from './feedback-here.js'
import { dataDir, siteFiles } from './site-files.js'

// main.js imports the app only once it knows there are songs.
// Fetching its files beside the page's own saves waiting for them after that.
const preloadApp = () => ({
  name: 'preload-app',
  transformIndexHtml: {
    order: 'post',
    handler(html, { bundle }) {
      // By what it holds: the chunk has no `facadeModuleId` once other chunks share code from it.
      const app = Object.values(bundle ?? {}).find((c) => Object.keys(c.modules ?? {}).some((m) => m.endsWith('/src/App.vue')));
      if (!app) return; // the dev server has no chunks
      const link = (file, attrs) => ({ tag: 'link', attrs: { ...attrs, crossorigin: true, href: `/${file}` }, injectTo: 'head' });
      return [
        ...[app.fileName, ...app.imports].filter((f) => !html.includes(f)).map((f) => link(f, { rel: 'modulepreload' })),
        ...[...(app.viteMetadata?.importedCss ?? [])].map((f) => link(f, { rel: 'preload', as: 'style' })),
      ];
    },
  },
})

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    vueDevTools(),
    buildChecks(),
    songsFeed(),
    siteFiles(),
    feedbackHere(),
    preloadApp(),
  ],
  // `npm run playtest` offers the finished game to phones on the same Wi-Fi.
  // cors lets the two games play each other's clips.
  preview: { cors: true, allowedHosts: ['.local'] },
  resolve: {
    // Settings first: HEARDLE_DATA can point them at another folder.
    alias: [
      { find: /^@\/settings\//, replacement: `${dataDir}/` },
      { find: '@', replacement: fileURLToPath(new URL('./src', import.meta.url)) },
    ],
  },
})
