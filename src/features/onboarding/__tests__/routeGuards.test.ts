/**
 * @jest-environment node
 */

// Minimal typings: this project has no @types/node.
interface Dirent {
  name: string;
  isDirectory(): boolean;
}
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('node:fs') as {
  readdirSync(p: string, o: { withFileTypes: true }): Dirent[];
  readFileSync(p: string, enc: 'utf8'): string;
};
const path = require('node:path') as { join(...p: string[]): string };
/* eslint-enable @typescript-eslint/no-require-imports */

/**
 * Every top-level screen must sit behind one of the root layout's guards. A screen left out
 * is open to everyone, and a brand-new user can land on it instead of the welcome slides.
 */
it('every top-level route is declared in the root layout', () => {
  const appDir = path.join(process.cwd(), 'src', 'app');
  const routes = fs
    .readdirSync(appDir, { withFileTypes: true })
    .filter((e) => !e.name.startsWith('_'))
    .map((e) => (e.isDirectory() ? e.name : e.name.replace(/\.tsx?$/, '')));
  const layout = fs.readFileSync(path.join(appDir, '_layout.tsx'), 'utf8');
  const declared = new Set([...layout.matchAll(/<Stack\.Screen name="([^"]+)"/g)].map((m) => m[1]));
  expect(routes.length).toBeGreaterThan(3);
  expect(routes.filter((r) => !declared.has(r))).toEqual([]);
});
