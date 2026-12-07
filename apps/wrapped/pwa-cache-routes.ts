/**
 * Runtime-cache matchers for immutable, edition-versioned data assets.
 * Protected previews (registry `access: "basic-auth"`) never match: their data
 * must not enter the public PWA cache.
 */
export function editionAssetPatterns(protectedIds: readonly string[]) {
  const edition = protectedIds.length ? `(?!(?:${protectedIds.join('|')})\\/)[^/]+` : '[^/]+';
  return {
    searchIndex: new RegExp(`\\/data\\/${edition}\\/search-v[0-9]+-[a-f0-9]{64}-[a-f0-9]{64}\\/(?:index\\.json|grams\\/[a-f0-9]{4,12}\\.bin|details\\/[0-9]+\\.json)$`),
    wrapped: new RegExp(`\\/data\\/${edition}\\/[^/]+\\/wrapped\\.json$`),
    speakers: new RegExp(`\\/data\\/${edition}\\/[^/]+\\/speakers\\/.*\\.json$`),
    speeches: new RegExp(`\\/data\\/${edition}\\/[^/]+\\/speeches.*\\.json$`),
    rankings: new RegExp(`\\/data\\/${edition}\\/[^/]+\\/(?:words|word_rankings|topic_rankings).*\\.json$`),
  } as const;
}
