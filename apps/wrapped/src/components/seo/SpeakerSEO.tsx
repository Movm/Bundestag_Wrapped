import { SEO } from './SEO';
import { SITE_CONFIG } from './constants';
import type { SpeakerWrapped } from '@/data/speaker-wrapped';
import { useOptionalEdition } from '@/edition/EditionProvider';
import { editionPath, editionSurface } from '@/edition/surface';

interface SpeakerSEOProps {
  speaker: SpeakerWrapped;
}

export function SpeakerSEO({ speaker }: SpeakerSEOProps) {
  const surface = editionSurface(useOptionalEdition());
  const canonicalPath = editionPath(surface, `wrapped/${speaker.slug}`);
  const title = `${speaker.name} (${speaker.party})`;

  const description = speaker.spiritAnimal
    ? `${speaker.name} ist ein ${speaker.spiritAnimal.emoji} ${speaker.spiritAnimal.name}: ` +
      `${speaker.speeches} Reden, ${speaker.totalWords.toLocaleString('de-DE')} Wörter. ` +
      `Entdecke das persönliche Bundestag Wrapped.`
    : `${speaker.name} (${speaker.party}): ${speaker.speeches} Reden im Bundestag. ` +
      `Entdecke die persönlichen Statistiken der 21. Wahlperiode.`;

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
      title={title}
      description={description}
      canonicalUrl={canonicalPath}
      ogType="profile"
      structuredData={personSchema}
    />
  );
}
