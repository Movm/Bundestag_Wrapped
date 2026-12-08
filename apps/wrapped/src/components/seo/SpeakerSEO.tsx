import { SEO } from './SEO';
import { SITE_CONFIG } from './constants';
import { speakerStoryMeta } from './route-meta';
import type { SpeakerWrapped } from '@/data/speaker-wrapped';
import { useOptionalEdition } from '@/edition/EditionProvider';
import { editionPath, editionSurface } from '@/edition/surface';

interface SpeakerSEOProps {
  speaker: SpeakerWrapped;
}

export function SpeakerSEO({ speaker }: SpeakerSEOProps) {
  const surface = editionSurface(useOptionalEdition());
  const canonicalPath = editionPath(surface, `wrapped/${speaker.slug}`);
  const meta = speakerStoryMeta(speaker);

  const personSchema = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: speaker.name,
    jobTitle: 'Mitglied des Bundestages',
    affiliation: {
      '@type': 'Organization',
      name: speaker.party,
    },
    memberOf: {
      '@type': 'Organization',
      name: 'Deutscher Bundestag',
      url: 'https://www.bundestag.de',
    },
    url: `${SITE_CONFIG.siteUrl}${canonicalPath}`,
  };

  return (
    <SEO
      title={meta.title}
      description={meta.description}
      canonicalUrl={canonicalPath}
      ogType="profile"
      structuredData={personSchema}
    />
  );
}
