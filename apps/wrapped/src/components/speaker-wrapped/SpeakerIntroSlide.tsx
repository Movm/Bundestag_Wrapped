import { motion } from 'motion/react';
import type { SpeakerWrapped } from '@/data/speaker-wrapped';
import { Slide } from '@/design-system/components/Slide';
import { Display, Eyebrow } from '@/design-system/components/Type';
import { ActionButton } from '@/design-system/components/ActionButton';
import { ENTER } from '@/design-system/motion';
import { getPartyTone } from '@/lib/party-colors';
import { playSound } from '@/lib/sounds';
import { displaySpeakerName } from '@/lib/speaker-profile-utils';
import { useOptionalEdition } from '@/edition/EditionProvider';
import { editionSurface } from '@/edition/surface';
import './speaker.css';

interface SpeakerIntroSlideProps {
  speaker: SpeakerWrapped;
  /** `restart`: "Neu beginnen" was pressed. */
  onStart?: (restart: boolean) => void;
  /** Saved progress exists: offers "Fortsetzen" and "Neu beginnen". */
  resumable?: boolean;
}

/** Speaker cover: huge name, party pill, start button (unlocks the scroll). */
export function SpeakerIntroSlide({ speaker, onStart, resumable = false }: SpeakerIntroSlideProps) {
  const surface = editionSurface(useOptionalEdition());

  const handleStart = (restart: boolean) => {
    playSound('click');
    onStart?.(restart);
  };

  return (
    <Slide shapes="cover">
      <motion.div variants={ENTER.stamp} className="self-start rotate-[-4deg]">
        <Eyebrow>Dein {surface.title}</Eyebrow>
      </motion.div>
      <Display level={1} size="xl">{displaySpeakerName(speaker)}</Display>
      <motion.span variants={ENTER.pop} className="sp-party" style={{ background: getPartyTone(speaker.party, 'light') }}>
        {speaker.party}
      </motion.span>
      <motion.div variants={ENTER.rise} className="flex flex-wrap gap-3">
        <ActionButton size="lg" icon="right" onClick={() => handleStart(false)}>{resumable ? 'Fortsetzen' : "Los geht's"}</ActionButton>
        {resumable && <ActionButton size="lg" icon="restart" variant="outline" onClick={() => handleStart(true)}>Neu beginnen</ActionButton>}
      </motion.div>
    </Slide>
  );
}
