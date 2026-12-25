import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { sveltekit } from '@sveltejs/kit/vite';
import adapter from '@sveltejs/adapter-static';
import { normalizePath, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

function compileLevelOutputs(): Plugin {
  const levelDirectory = normalizePath(resolve('src/lib/content/levels'));
  return {
    name: 'compile-level-outputs',
    enforce: 'post',
    async transform(_, id) {
      if (!id.startsWith(`${levelDirectory}/`) || !id.endsWith('.json')) return;

      const source = await readFile(id, 'utf8');
      const { testPlan, ...level }: Record<string, unknown> = JSON.parse(source.replace(/^\uFEFF/, ''));
      if (testPlan === undefined) return;
      if (!testPlan || typeof testPlan !== 'object') this.error(`Invalid test plan in ${id}`);
      const { expectedOutput, ...plan } = testPlan as Record<string, unknown>;
      if (typeof expectedOutput !== 'string' || !expectedOutput.trim()) {
        this.error(`Missing expected output formula in ${id}`);
      }

      const input = plan.input as { kind?: string; generate?: unknown } | undefined;
      if (input?.kind === 'generated' && (typeof input.generate !== 'string' || !input.generate.trim())) {
        this.error(`Missing input generator in ${id}`);
      }
      const generator = input?.kind === 'generated' ? `testPlan.input.generate = (\n${input.generate}\n);` : '';
      const code = `const testPlan = ${JSON.stringify(plan)};
${generator}
testPlan.expectedOutput = (
${expectedOutput}
);
export default { ...${JSON.stringify(level)}, testPlan };`;
      return { code, map: { mappings: '' } };
    },
  };
}

export default defineConfig(({ mode }) => ({
  define: {
    'import.meta.env.PUBLIC_SITE_URL': JSON.stringify(process.env.PUBLIC_SITE_URL ? process.env.PUBLIC_SITE_URL.replace(/\/+$/, '') + '/' : '')
  },
  plugins: [
    sveltekit({
      adapter: adapter(mode === 'debug' ? { pages: 'build-debug', assets: 'build-debug' } : {}),
      outDir: mode === 'debug' ? '.svelte-kit-debug' : '.svelte-kit',
      serviceWorker: { register: true },
    }),
    compileLevelOutputs(),
  ],
  resolve: {
    alias: {
      '#lib': resolve('src/lib')
    }
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node'
  }
}));
