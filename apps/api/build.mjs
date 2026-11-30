import { build } from 'esbuild';
import manifest from './package.json' with { type: 'json' };

// Runtime dependencies stay external and are installed in the image. Everything else,
// including the contracts package, is bundled.
await build({
  absWorkingDir: import.meta.dirname,
  entryPoints: ['src/server.ts', 'src/db/migrate.ts', 'src/db/seed.ts'],
  outbase: 'src',
  outdir: 'dist',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node24',
  external: Object.keys(manifest.dependencies),
  sourcemap: true,
});
