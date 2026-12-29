// The page: `npx vite web` to work on it (127.0.0.1 only), `npx vite build web` for web/dist, a static site.
import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { daedala } from 'daedala/vite';

// (daedala/vite lets the dev server read `<root>/web` instead of the project when a project has no plugins: named here)
const project = fileURLToPath(new URL('..', import.meta.url));

// The picture a link shows when it is shared needs the site's whole address: SITE_URL=https://example.com/gather/ npm run build
const card = site => ({ name: 'gather:card', transformIndexHtml: () => !site ? [] : [['og:title', 'Gather'], ['og:description', 'Clear glass, hot from the furnace, is rolled over crushed blue, twisted, blown and spun out into a bowl. Take hold of the time and run it either way.'], ['og:type', 'website'], ['og:url', site], ['og:image', new URL('card.jpg', site).href], ['og:image:width', '1200'], ['og:image:height', '630'], ['og:image:alt', 'A round glass bowl striped in white and blue, held out on a steel rod in a glass workshop at dusk. The evening in the window shines through its wall, and the furnace burns beside it.']].map(([property, content]) => ({ tag: 'meta', attrs: { property, content }, injectTo: 'head' })).concat({ tag: 'meta', attrs: { name: 'twitter:card', content: 'summary_large_image' }, injectTo: 'head' }) });

export default defineConfig({
  root: new URL('.', import.meta.url).pathname,
  base: './',
  plugins: [daedala(), card(process.env.SITE_URL)],
  resolve: { dedupe: ['three', 'daedala'] },
  server: { host: '127.0.0.1', port: 4461, strictPort: true, fs: { allow: [project] } },
  preview: { host: '127.0.0.1', port: 4462, strictPort: true },
  build: { target: 'esnext', outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 4000, rollupOptions: { input: ['index.html', 'bowl.html'].map(f => fileURLToPath(new URL(f, import.meta.url))) } },
});
