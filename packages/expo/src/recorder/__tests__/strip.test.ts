/**
 * `withRecorderStrip` over the import graph of both React Native entries, on a
 * build without recorder env: the env-gated one loses the recorder, the host's
 * keeps all of it.
 */
import { describe, expect, it } from 'bun:test';
import { existsSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { withRecorderStrip } = require('../../../plugin/metro.js') as {
  withRecorderStrip: (config: { resolver: object }) => {
    resolver: { resolveRequest: (ctx: object, name: string, platform: string) => { filePath?: string } };
  };
};

const SRC = join(import.meta.dir, '../..');

/** Every specifier under `entry` that the strip redirects, and what else it reaches. */
async function walk(entry: string) {
  const { resolver } = withRecorderStrip({ resolver: {} });
  const seen = new Set<string>();
  const stripped = new Set<string>();
  const visit = async (file: string): Promise<void> => {
    if (seen.has(file)) return;
    seen.add(file);
    const originModulePath = join('/app/node_modules/@vitrinka/expo/build/module', relative(SRC, file));
    const code = await Bun.file(file).text();
    for (const { path } of new Bun.Transpiler({ loader: 'tsx' }).scanImports(code)) {
      const to = resolver.resolveRequest({ originModulePath, resolveRequest: () => ({}) }, path, 'ios');
      if (to.filePath) stripped.add(path);
      else if (path.startsWith('.')) {
        const base = join(dirname(file), path);
        const next = [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`].find((f) => existsSync(f));
        if (!next) throw new Error(`cannot resolve ${path} from ${file}`);
        await visit(next);
      }
    }
  };
  await visit(join(SRC, entry));
  return { stripped: [...stripped].sort(), files: [...seen].map((f) => relative(SRC, f)) };
}

describe('withRecorderStrip', () => {
  it('redirects everything the env gate reaches', async () => {
    const gate = await walk('recorder/index.tsx');
    expect(gate.stripped).toEqual(['./RecorderProvider', './hud/AnnotateOverlay', './hud/RecorderPill']);
    expect(gate.files).toEqual(['recorder/index.tsx']);
  });

  it('leaves the host entry whole', async () => {
    const host = await walk('recorder/host/index.tsx');
    expect(host.stripped).toEqual([]);
    expect(host.files).toEqual(
      expect.arrayContaining(['recorder/hud/RecorderHud.tsx', 'recorder/hud/AnnotateOverlay.tsx', 'recorder/queue.ts']),
    );
    // Nor does it carry the device link or the build's env.
    expect(host.files).not.toContain('recorder/link.ts');
    expect(host.files).not.toContain('recorder/expo-defaults.ts');
  });
});
