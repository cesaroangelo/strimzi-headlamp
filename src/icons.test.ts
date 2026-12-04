/// <reference types="node" />
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ICON_COLLECTIONS } from './icons';

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && !/\.(test|stories)\.tsx?$/.test(name) ? [path] : [];
  });
}

describe('bundled icons', () => {
  it('include every Iconify icon the plugin names', () => {
    const bundled = new Set(
      ICON_COLLECTIONS.flatMap(c => Object.keys(c.icons).map(name => `${c.prefix}:${name}`))
    );
    const used = sourceFiles(join(__dirname))
      .flatMap(file => [
        ...readFileSync(file, 'utf8').matchAll(/['"]((?:mdi|streamline-ultimate):[a-z0-9-]+)['"]/g),
      ])
      .map(match => match[1]);

    expect(used.length).toBeGreaterThan(0);
    // If this fails, run: npm run icons
    expect(used.filter(name => !bundled.has(name))).toEqual([]);
  });
});
