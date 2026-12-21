import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coincide, coincideNombre } from '../src/glob.js';

test('prefijo de directorio: todo lo que esté debajo', () => {
  assert.ok(coincide('migrations/', 'migrations/001.sql'));
  assert.ok(coincide('migrations/', 'migrations/2026/001.sql'));
  assert.ok(!coincide('migrations/', 'src/migrations.ts'));
  assert.ok(!coincide('migrations/', 'migrations-old/001.sql'));
});

test('sin barra: nombre de archivo a cualquier profundidad', () => {
  assert.ok(coincide('.env*', '.env'));
  assert.ok(coincide('.env*', '.env.local'));
  assert.ok(coincide('.env*', 'apps/web/.env.production'));
  assert.ok(!coincide('.env*', 'src/environment.ts'));
  assert.ok(coincide('package.json', 'packages/ui/package.json'));
});

test('con barra: ruta completa, * no cruza directorios y ** sí', () => {
  assert.ok(coincide('packages/*/src/index.ts', 'packages/ui/src/index.ts'));
  assert.ok(!coincide('packages/*/src/index.ts', 'packages/ui/lib/src/index.ts'));
  assert.ok(coincide('**/*.config.*', 'astro.config.mjs'));
  assert.ok(coincide('**/*.config.*', 'apps/web/vite.config.ts'));
  assert.ok(!coincide('**/*.config.*', 'src/config.ts'));
  assert.ok(coincide('src/lib/queue.ts', 'src/lib/queue.ts'));
  assert.ok(!coincide('src/lib/queue.ts', 'src/lib/queue.test.ts'));
});

test('los caracteres especiales de regex se escapan', () => {
  assert.ok(!coincide('a.b', 'aXb'));
  assert.ok(coincide('a.b', 'dir/a.b'));
  assert.ok(coincide('lib/(grupo)/x.ts', 'lib/(grupo)/x.ts'));
});

test('coincideNombre compara el nombre entero, no su último segmento: v* no protege feature/v2', () => {
  assert.ok(coincideNombre('v*', 'v2'));
  assert.ok(!coincideNombre('v*', 'feature/v2'), 'coincide lo atraparía por el nombre de archivo');
  assert.ok(coincide('v*', 'feature/v2'));
  assert.ok(coincideNombre('dev-sprint-*', 'dev-sprint-12'));
  assert.ok(coincideNombre('changeset-release/*', 'changeset-release/main'));
  assert.ok(!coincideNombre('release/*', 'release/2026/q4'), '* no cruza «/»');
  assert.ok(coincideNombre('release/**', 'release/2026/q4'));
});
