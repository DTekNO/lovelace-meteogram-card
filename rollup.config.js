import typescript from '@rollup/plugin-typescript';
import resolve from '@rollup/plugin-node-resolve';
import terser from '@rollup/plugin-terser';
import json from '@rollup/plugin-json';

const dev = process.env.ROLLUP_WATCH;

function makePlugins() {
  return [
    resolve({
      browser: true,
      dedupe: ['lit']
    }),
    json(),
    typescript({
      compilerOptions: {
        skipLibCheck: true,
        allowSyntheticDefaultImports: true,
        sourceMap: dev ? true : false,
      }
    }),
    !dev && terser({
      format: {
        comments: false // Keep comments to preserve the banner
      },
      ecma: 2020,
      compress: true,
      // mangle: {
      //   properties: {
      //     regex: /^_/,
      //   },
      // },
    }),
  ];
}

// Single file: everything inlined, including every locale's translations.
// This is what every Home Assistant before 2026.12 installs, and what 2026.12+
// falls back to if the ZIP below is damaged or missing. See tools/package-zip.mjs.
const singleFile = {
  input: 'src/meteogram-card.ts',
  output: {
    file: 'dist/meteogram-card.js',
    format: 'es',
    sourcemap: dev ? true : false,
    // src/translations.ts loads most locales through a dynamic import(), which Rollup
    // otherwise splits into their own chunk even with a single "file" output. Inlining
    // keeps this build genuinely single-file, exactly like before chunking existed.
    inlineDynamicImports: true,
  },
  plugins: makePlugins(),
  external: [
    // Remove 'lit' and 'lit/decorators.js' from externals so they are bundled
  ]
};

// Chunked: the same card, but src/translations.ts loads every locale except
// English through a dynamic import(), so Rollup splits each one into its own
// chunk instead of inlining it here. tools/package-zip.mjs zips this directory
// as meteogram-card.zip, which Home Assistant 2026.12+ installs instead of the
// single file above, downloading only the chunks a given install needs.
const chunked = {
  input: 'src/meteogram-card.ts',
  output: {
    dir: 'dist/chunked',
    format: 'es',
    entryFileNames: 'meteogram-card.js',
    chunkFileNames: 'chunks/translations/[name]-[hash].js',
    sourcemap: dev ? true : false,
  },
  plugins: makePlugins(),
};

// Dev/watch keeps building only the single file — the chunked output is a
// release concern, and watching two output trees would double every rebuild.
export default dev ? singleFile : [singleFile, chunked];
