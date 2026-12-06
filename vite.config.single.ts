import { defineConfig, type Plugin } from 'vite'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { deflateRawSync } from 'node:zlib'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { standaloneHtml } from './build/standalone-html'
import { dependencyProvenance } from './build/dependency-provenance'
import { bootGuard } from './build/boot-guard'

/** The hosted policy's script and connect hosts do not fit a file:// page, but
 * images and media keep a policy: notes and chat cannot load remote images,
 * audio or video (beacons); map tiles, pasted screenshots and whiteboard images
 * still load. Scripts are the file's own inline code, blob: workers (data:
 * where a library probes or falls back) and WebAssembly (whiteboard image
 * resizing and font subsetting); frames, plugins, form posts and <base> are
 * refused. connect-src stays open: analysts connect this file to team servers,
 * AI endpoints, integrations and cloud storage of their choosing, and
 * connection-policy.ts reads a policy without connect-src as open.
 * Chromium applies this policy to file:// pages; WebKit does not. */
const STANDALONE_CSP = '<meta http-equiv="Content-Security-Policy" content="img-src \'self\' data: blob: https://*.basemaps.cartocdn.com; media-src \'self\' data: blob:; script-src \'unsafe-inline\' \'wasm-unsafe-eval\' blob:; worker-src blob: data:; object-src \'none\'; base-uri \'none\'; form-action \'none\'; frame-src \'none\'">';

function stripCSPForSingleFile(): Plugin {
  return {
    name: 'strip-csp-meta',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const hostedCSP = /<meta\s+http-equiv="Content-Security-Policy"[^>]*\/?\s*>/i;
        if (!hostedCSP.test(html)) throw new Error('Standalone build expects the hosted Content-Security-Policy meta to replace.');
        // The hosted stale-chunk guard is unnecessary for a monolithic file.
        // Remove the exact tag index.html carries, and fail if it is missing or
        // repeated rather than leave a reference to a file the standalone lacks.
        const parts = html.replace(hostedCSP, STANDALONE_CSP).split('<script src="./chunk-reload-guard.js"></script>');
        if (parts.length !== 2) throw new Error('Standalone build expects exactly one hosted chunk-reload guard to remove.');
        return parts.join('');
      },
    },
  };
}

/** Excalidraw ships font URI strings rather than Vite asset imports. Replace
 * those known packaged assets at build time so file:// never needs sibling
 * files, an HTTP origin, a CDN, or a platform-installed CJK fallback font. */
function standaloneAssets(): Plugin {
  return {
    name: 'standalone-self-contained-assets',
    enforce: 'pre',
    transform(source, id) {
      if (id.includes('/src/') && /\.[jt]sx?(?:\?|$)/.test(id)) {
        source = source.replace(/(['"])([^'"\n]+\?worker)\1/g, '$1$2&inline$1');
      }
      if (id.includes('/@excalidraw/excalidraw/') && /\.(?:js|css)(?:\?|$)/.test(id)) {
        source = source.replace(/(['"])(\.?\/fonts\/[^'"\n]+\.woff2)\1/g, (_match, quote: string, uri: string) => {
          const path = resolve(__dirname, 'public', uri.replace(/^\.?\//, ''));
          const encoded = readFileSync(path).toString('base64');
          return `${quote}data:font/woff2;base64,${encoded}${quote}`;
        });
      }
      return { code: source, map: null };
    },
  };
}

function inlineFaviconForSingleFile(): Plugin {
  return {
    name: 'inline-favicon',
    transformIndexHtml(html) {
      const svgPath = resolve(__dirname, 'public/logo.svg');
      const svgContent = readFileSync(svgPath, 'utf-8');
      const dataUri = `data:image/svg+xml;base64,${Buffer.from(svgContent).toString('base64')}`;
      return html
        .replace(/<link\s+rel="icon"[^>]*\/?\s*>/i, `<link rel="icon" type="image/svg+xml" href="${dataUri}" />`)
        .replace(/<link\s+rel="apple-touch-icon"[^>]*\/?\s*>/i, `<link rel="apple-touch-icon" href="${dataUri}" />`)
        .replace(/<link\s+rel="manifest"[^>]*\/?\s*>/i, '');
    },
  };
}

function standaloneNotices(): Plugin {
  return {
    name: 'standalone-third-party-notices',
    transformIndexHtml() {
      const directory = resolve(__dirname, 'public/licenses');
      const notices = Object.fromEntries(readdirSync(directory).filter(name => name.endsWith('.txt')).sort()
        .map(name => [name, readFileSync(join(directory, name), 'utf-8')]));
      if (!notices['excalidraw-fonts.txt']) throw new Error('Standalone font distribution requires its bundled notices');
      return [{ tag: 'script', attrs: { id: 'standalone-third-party-notices', type: 'application/json' },
        children: JSON.stringify(notices).replace(/</g, '\\u003c'), injectTo: 'body' }];
    },
  };
}

// Bundle non-English locale files into the standalone build so language switching
// works without HTTP requests (file:// protocol can't serve them).
// Each language is deflate-compressed and base64-encoded so it sits in the
// bundle as a compact string rather than a huge parsed object literal.
// pako.inflateRaw() decompresses lazily at runtime, only when the user
// actually switches to that language.
function loadCompressedLocales(): Record<string, string> {
  const localesDir = join(__dirname, 'public/locales');
  const result: Record<string, string> = {};
  for (const lang of readdirSync(localesDir)) {
    if (lang === 'en') continue;
    const langDir = join(localesDir, lang);
    const langData: Record<string, unknown> = {};
    for (const nsFile of readdirSync(langDir)) {
      if (!nsFile.endsWith('.json')) continue;
      const ns = nsFile.replace('.json', '');
      langData[ns] = JSON.parse(readFileSync(join(langDir, nsFile), 'utf-8'));
    }
    const compressed = deflateRawSync(Buffer.from(JSON.stringify(langData), 'utf-8'));
    result[lang] = compressed.toString('base64');
  }
  return result;
}

export default defineConfig({
  plugins: [standaloneAssets(), react(), tailwindcss(), stripCSPForSingleFile(), bootGuard({ standalone: true, localesDir: resolve(__dirname, 'public/locales') }), inlineFaviconForSingleFile(), standaloneNotices(), dependencyProvenance('standalone'), standaloneHtml()],
  base: './',
  esbuild: { supported: { 'inline-script': true, 'inline-style': true } },
  worker: {
    // Chromium file:// documents cannot start blob module workers. A bundled
    // classic worker keeps regex isolation without an HTTP origin or imports.
    format: 'iife',
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
  define: {
    __STANDALONE__: JSON.stringify(true),
    __BUILD_TIME__: JSON.stringify(Date.now()),
    __APP_VERSION__: JSON.stringify(JSON.parse(readFileSync(resolve(__dirname, 'package.json'), 'utf-8')).version),
    __STANDALONE_LOCALES_GZ__: JSON.stringify(loadCompressedLocales()),
  },
  build: {
    outDir: 'dist-single',
    assetsInlineLimit: () => true,
    assetsDir: '',
    cssCodeSplit: false,
    modulePreload: false,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
})
