/**
 * Two build faces, both landing in `lib/`.
 *
 * The host half is an ordinary ESM module. The browser half is a closure
 * factory: the artifact calls `window.__ModuleLoader__.load({ id, factory })`
 * and resolves everything the shell already holds through the `require` the
 * loader hands to that factory. This is the shape the repository's shared
 * preset produces; it is restated here because that preset lives inside the
 * harness checkout and an installed plugin has no path to it.
 *
 * The PDF side is why this file reads the filesystem. PDF.js on a page that has
 * no module URL cannot fetch its worker, its character maps, its standard fonts,
 * or its image decoders — so all four travel inside this bundle, gzipped and
 * base64'd, and are inflated only when a document is actually opened. Without
 * them a Chinese scan renders blank and an old typeface throws.
 *
 * Nothing is emitted as a type declaration: the browser half is the product,
 * and a published `types` field that pointed at nothing would be worse than
 * none.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { defineConfig } from 'tsdown'

/** The package id the loader stamps on this bundle and keys its module row by. */
const ID = '@argszero/dsh-annotation'

/**
 * Module-table identities the shell seeds before any plugin bundle runs.
 * Every one of them stays a `require`; a private copy would be a second React
 * and a second set of slots.
 */
const SHELL_MODULES = [
  'react',
  'react/jsx-runtime',
  'react-dom',
  'react-dom/client',
  '@deepseek-ai/cordis',
  'zod',
  '@tanstack/react-virtual',
  '@deepseek-ai/dsh-client-store',
  '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/dsh-client-ui-primitives',
  '@deepseek-ai/dsh-client-ui-dockkit',
]

const require = createRequire(import.meta.url)

/** Compress one file into the base64 the browser will inflate again. */
function encode(path: string): string {
  return gzipSync(readFileSync(path), { level: 9 }).toString('base64')
}

/** Every file of one resource directory, keyed by the name PDF.js asks for. */
function directory(root: string, name: string): Record<string, string> {
  return Object.fromEntries(readdirSync(join(root, name))
    .filter(file => !file.startsWith('LICENSE') && !file.startsWith('.'))
    .sort()
    .map(file => [file, encode(join(root, name, file))]))
}

/**
 * The worker source and the three resource families PDF.js 6 asks for by name.
 * @returns the bundle injected as `__DSH_PDFJS_ASSETS__`.
 */
function pdfBundle(): Record<string, unknown> {
  const root = dirname(require.resolve('pdfjs-dist/package.json'))
  return {
    worker: encode(join(root, 'build/pdf.worker.min.mjs')),
    cMapUrl: directory(root, 'cmaps'),
    standardFontDataUrl: directory(root, 'standard_fonts'),
    wasmUrl: directory(root, 'wasm'),
  }
}

export default defineConfig([
  {
    name: ID,
    entry: ['src/index.ts'],
    outDir: 'lib',
    format: ['esm'],
    platform: 'node',
    target: 'es2022',
    dts: false,
    clean: false,
    sourcemap: false,
    // `type: module` makes tsdown rename an ESM entry to `.mjs`; the manifest
    // names `lib/index.js`, so the name is pinned here rather than left to a
    // default that the package layout would contradict.
    outputOptions: { entryFileNames: 'index.js' },
  },
  {
    name: `${ID}/client`,
    entry: { client: 'src/client/index.tsx' },
    outDir: 'lib',
    format: ['cjs'],
    platform: 'browser',
    target: 'es2022',
    dts: false,
    clean: false,
    sourcemap: false,
    external: SHELL_MODULES,
    // PDF.js ships a browser build behind its `browser` field; without this the
    // Node ordering would win and the bundle would carry a `fs` dependency.
    inputOptions: { resolve: { mainFields: ['browser', 'module', 'main'], aliasFields: [['browser']] } },
    // Libraries that read `process.env.NODE_ENV` at module scope get the
    // production answer baked in; a browser bundle has no `process`.
    define: {
      'process.env.NODE_ENV': '"production"',
      'import.meta.env.MODE': '"production"',
      'import.meta.env': '{"MODE":"production"}',
      __DSH_PDFJS_ASSETS__: JSON.stringify(pdfBundle()),
    },
    outputOptions: {
      entryFileNames: 'client.js',
      // The loader hands the factory a synchronous `require` backed by the
      // module table. Opening the factory as a banner and returning its
      // `module.exports` as a footer is what turns a CommonJS bundle into that
      // factory; `intro` gives the bundle the `module` binding it expects.
      banner: `window.__ModuleLoader__.load({ id: ${JSON.stringify(ID)}, factory: (require) => {`,
      footer: 'return module.exports; } });',
      intro: 'var module = { exports: {} }; var exports = module.exports;',
    },
  },
])
