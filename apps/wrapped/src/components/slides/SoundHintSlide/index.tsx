import { motion } from 'motion/react';
import { Slide } from '@/design-system/components/Slide';
import { Display, Mark } from '@/design-system/components/Type';
import { ENTER } from '@/design-system/motion';

/** Before the first question: the story plays music and quiz sounds, so ask to turn the device's sound on. */
export function SoundHintSlide() {
  return (
    <Slide shapes="orbit">
      <Display size="hero" className="ds-sound-title">
        Besser mit<br />
        <Mark block>Ton</Mark>
      </Display>
      <motion.p variants={ENTER.rise} className="ds-statement">
        Schalte den Sound an für die beste Experience.
      </motion.p>
    </Slide>
  );
}
