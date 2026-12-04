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
 * Nothing is emitted as a type declaration: the browser half is the product,
 * and a published `types` field that pointed at nothing would be worse than
 * none.
 */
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
    // Libraries that read `process.env.NODE_ENV` at module scope get the
    // production answer baked in; a browser bundle has no `process`.
    define: {
      'process.env.NODE_ENV': '"production"',
      'import.meta.env.MODE': '"production"',
      'import.meta.env': '{"MODE":"production"}',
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
