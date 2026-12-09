import { configDefaults, defineConfig, mergeConfig } from 'vitest/config'

import viteConfig from './vite.config.ts'

export default defineConfig((env) =>
  mergeConfig(
    viteConfig(env),
    defineConfig({
      test: {
        exclude: [
          ...configDefaults.exclude,
          '.output/**',
          '.tanstack/**',
          'packages/pomi-ts-sdk/src/generated*.test.ts',
          'packages/pomi-ts-sdk/sdk-gen/**/*.test.ts',
        ],
        environment: 'jsdom',
        maxWorkers: 2,
        environmentOptions: {
          jsdom: {
            url: 'http://localhost:5174',
          },
        },
        setupFiles: ['./src/test/setup.ts'],
      },
    }),
  ),
)
