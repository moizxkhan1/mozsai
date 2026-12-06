import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';

// The landing site is plain multi-page HTML. Shared blocks (head, header, contact, footer)
// live in partials/ and are pulled in with <!-- @include name --> at build and dev time.
const includes = {
  name: 'html-includes',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) =>
      html.replace(/<!--\s*@include\s+([\w-]+)\s*-->/g, (_, name) =>
        readFileSync(resolve(__dirname, 'partials', `${name}.html`), 'utf8')),
  },
};

export default defineConfig({
  plugins: [includes],
  build: {
    rollupOptions: {
      input: {
        home: resolve(__dirname, 'index.html'),
        games: resolve(__dirname, 'game-development/index.html'),
        product: resolve(__dirname, 'product-ai/index.html'),
      },
    },
  },
});
