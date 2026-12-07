import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildConfiguredEditionQuizModel } from '../src/domain/edition-quiz';
import type { WrappedData } from '@/data/wrapped';
import type { EditionQuizConfiguration } from '@/generated/wrapped-contract-v1';

// The client leaves out quiz groups it cannot build (older apps meet newer data).
// For the data this build ships, every configured group must be built.
const publicRoot = path.resolve(import.meta.dirname, '../public');
const readJson = (file: string) => JSON.parse(readFileSync(file, 'utf8'));
const registry = readJson(path.join(publicRoot, 'data/editions.json')) as { editions: { id: string; manifestUrl: string }[] };

describe('shipped editions', () => {
  it.each(registry.editions.map(edition => [edition.id, edition.manifestUrl]))('%s builds every configured quiz group', (_id, manifestUrl) => {
    const dir = path.dirname(path.join(publicRoot, manifestUrl));
    const manifest = readJson(path.join(dir, 'manifest.json')) as { content?: string; assets: { wrapped: string } };
    const contentFile = manifest.content && path.join(dir, manifest.content);
    const configuration = contentFile && existsSync(contentFile)
      ? (readJson(contentFile) as { quiz?: EditionQuizConfiguration }).quiz
      : undefined;
    if (!configuration) return;
    const data = readJson(path.join(dir, manifest.assets.wrapped)) as WrappedData;
    const model = buildConfiguredEditionQuizModel(data, configuration);
    expect(Object.keys(model)).toEqual(configuration.groups.map(group => group.id));
  });
});
