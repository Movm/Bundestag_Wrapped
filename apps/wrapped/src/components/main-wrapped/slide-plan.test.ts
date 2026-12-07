import { describe, expect, it } from 'vitest';
import type { EditionQuizModel } from '@/domain/edition-quiz';
import { countCorrectAnswers } from '@/stores/quizStore';
import { buildActiveSlidePlan, getQuizSlides, hasAvailableMoinQuiz } from './slide-plan';
import { normalizeSection } from './useScrollWrapped';

function quizModel(ids: (keyof EditionQuizModel)[]): EditionQuizModel {
  return Object.fromEntries(ids.map((id) => [id, { id }])) as EditionQuizModel;
}

describe('active slide plan', () => {
  it('removes only the matching speech story group', () => {
    const plan = buildActiveSlidePlan(
      quizModel(['quiz-topics', 'quiz-signature', 'quiz-drama', 'quiz-common-words', 'quiz-gender']),
      [],
    );

    expect(plan).not.toContain('intro-speeches');
    expect(plan).not.toContain('quiz-speeches');
    expect(plan).not.toContain('chart-speeches');
    expect(plan).toContain('quiz-topics');
    expect(plan).toContain('quiz-drama');
  });

  it('keeps no orphaned topic slides when the topic question is unavailable', () => {
    const plan = buildActiveSlidePlan(quizModel(['quiz-speeches']), []);

    expect(plan).not.toContain('intro-topics');
    expect(plan).not.toContain('info-topics');
    expect(plan).not.toContain('reveal-topics');
    expect(plan).toContain('quiz-speeches');
  });

  it.each([[[]], [[{ name: 'Person A', party: 'A' }]]])(
    'does not include a locked Moin quiz with fewer than two distinct options',
    (speakers) => {
      const plan = buildActiveSlidePlan(quizModel(['quiz-topics']), speakers);

      expect(hasAvailableMoinQuiz(speakers)).toBe(false);
      expect(plan).not.toContain('quiz-moin');
      expect(plan).not.toContain('intro-moin');
    },
  );

  it('derives total questions and score from the reduced plan', () => {
    const plan = buildActiveSlidePlan(
      quizModel(['quiz-topics', 'quiz-drama']),
      [{ name: 'Person A', party: 'A' }, { name: 'Person B', party: 'B' }],
    );
    const quizzes = getQuizSlides(plan);

    expect(quizzes).toEqual(['quiz-topics', 'quiz-drama', 'quiz-moin']);
    expect(countCorrectAnswers({ 'quiz-topics': true, 'quiz-drama': false, 'quiz-speeches': true }, quizzes)).toBe(1);
  });

  it('repairs persisted progress that points to a removed slide', () => {
    const plan = buildActiveSlidePlan(quizModel(['quiz-topics']), []);

    expect(normalizeSection('quiz-speeches', plan)).toBe('intro');
    expect(normalizeSection('quiz-topics', plan)).toBe('quiz-topics');
  });

  it('orders configured groups and renders a custom supported question without orphaned slides', () => {
    const plan = buildActiveSlidePlan(
      quizModel(['quiz-topics', 'quiz-drama', 'quiz-bonus']),
      [],
      { version: 1, groups: [{ id: 'quiz-drama' }, { id: 'quiz-bonus' }, { id: 'quiz-topics' }] },
    );
    expect(getQuizSlides(plan)).toEqual(['quiz-drama', 'quiz-bonus', 'quiz-topics']);
    expect(plan).not.toContain('intro-speeches');
    expect(normalizeSection('quiz-speeches', plan)).toBe('intro');
  });

  it('adds explanation and ranking slides for the new comparison questions', () => {
    const plan = buildActiveSlidePlan(
      quizModel(['quiz-topic-riser', 'quiz-word-riser', 'quiz-youth-language']),
      [],
      {
        version: 1,
        groups: [
          { id: 'quiz-topic-riser' },
          { id: 'quiz-word-riser' },
          { id: 'quiz-youth-language' },
        ],
      },
    );

    expect(plan).toEqual([
      'intro',
      'info-disclaimer',
      'intro-sound',
      'quiz-topic-riser',
      'reveal-topic-riser-context',
      'info-topic-riser',
      'reveal-topic-risers',
      'quiz-word-riser',
      'info-word-riser',
      'reveal-word-risers',
      'intro-youth-language',
      'quiz-youth-language',
      'info-youth-word',
      'share',
      'outro',
      'finale',
    ]);
  });

  it('adds signature-word movements only when year-over-year data exists', () => {
    const model = quizModel(['quiz-signature']);
    const configuration = { version: 1 as const, groups: [{ id: 'quiz-signature' }] };

    expect(buildActiveSlidePlan(model, [], configuration)).not.toContain('reveal-signature-movements');
    expect(buildActiveSlidePlan(model, [], configuration, true)).toEqual([
      'intro',
      'info-disclaimer',
      'intro-sound',
      'intro-vocabulary',
      'quiz-signature',
      'reveal-signature',
      'reveal-signature-movements',
      'share',
      'outro',
      'finale',
    ]);
  });

  it('tells youth words and Gen Z as one story, the Jugendwort story right after the question', () => {
    const configuration = { version: 1 as const, groups: [{ id: 'quiz-youth-language' }, { id: 'quiz-mention' }, { id: 'quiz-genz' }] };
    const model = quizModel(['quiz-youth-language', 'quiz-mention', 'quiz-genz']);
    expect(buildActiveSlidePlan(model, [], configuration, true)).toEqual([
      'intro', 'info-disclaimer', 'intro-sound',
      'intro-youth-language', 'quiz-youth-language', 'info-youth-word', 'intro-genz', 'quiz-genz', 'info-genz',
      'intro-mention', 'quiz-mention', 'info-mention',
      'share', 'outro', 'finale',
    ]);
    // Without a Gen Z question there is no Gen Z chapter.
    const plain = buildActiveSlidePlan(quizModel(['quiz-youth-language']), [], configuration, true);
    expect(plain).not.toContain('intro-genz');
  });

  it('keeps the Gen Z chapter on its own when there is no youth question', () => {
    const configuration = { version: 1 as const, groups: [{ id: 'quiz-youth-language' }, { id: 'quiz-genz' }] };
    expect(buildActiveSlidePlan(quizModel(['quiz-genz']), [], configuration)).toEqual([
      'intro', 'info-disclaimer', 'intro-sound', 'intro-genz', 'quiz-genz', 'info-genz', 'share', 'outro', 'finale',
    ]);
  });

  it('adds the mention section after the youth language when its question exists', () => {
    const configuration = { version: 1 as const, groups: [{ id: 'quiz-youth-language' }, { id: 'quiz-mention' }] };
    expect(buildActiveSlidePlan(quizModel(['quiz-youth-language']), [], configuration)).not.toContain('intro-mention');
    const plan = buildActiveSlidePlan(quizModel(['quiz-youth-language', 'quiz-mention']), [], configuration);
    expect(plan.slice(plan.indexOf('info-youth-word'), plan.indexOf('info-youth-word') + 4)).toEqual([
      'info-youth-word', 'intro-mention', 'quiz-mention', 'info-mention',
    ]);
  });

  it('tells the GTA 6 story after the moment of the year, only when its question exists', () => {
    const configuration = { version: 1 as const, groups: [{ id: 'quiz-mention' }, { id: 'quiz-gta' }] };
    expect(buildActiveSlidePlan(quizModel(['quiz-mention']), [], configuration)).not.toContain('intro-gta');
    expect(buildActiveSlidePlan(quizModel(['quiz-mention', 'quiz-gta']), [], configuration)).toEqual([
      'intro', 'info-disclaimer', 'intro-sound',
      'intro-mention', 'quiz-mention', 'info-mention',
      'intro-gta', 'quiz-gta', 'info-gta',
      'share', 'outro', 'finale',
    ]);
  });

  it('tells Männer gegen Frauen as two duels, the opener only with the word duel', () => {
    const configuration = { version: 1 as const, groups: [{ id: 'quiz-gender-word' }, { id: 'quiz-gender-topic' }] };
    expect(buildActiveSlidePlan(quizModel(['quiz-gender-word', 'quiz-gender-topic']), [], configuration)).toEqual([
      'intro', 'info-disclaimer', 'intro-sound',
      'intro-gender-check', 'quiz-gender-word', 'reveal-gender-word', 'reveal-gender-words',
      'quiz-gender-topic', 'reveal-gender-topics',
      'share', 'outro', 'finale',
    ]);
    expect(buildActiveSlidePlan(quizModel(['quiz-gender-topic']), [], configuration)).not.toContain('intro-gender-check');
  });

  it('tells the chancellor chapter after the mention only when its question exists', () => {
    const configuration = { version: 1 as const, groups: [{ id: 'quiz-mention' }, { id: 'quiz-chancellor' }] };
    expect(buildActiveSlidePlan(quizModel(['quiz-mention']), [], configuration)).not.toContain('intro-chancellor');
    expect(buildActiveSlidePlan(quizModel(['quiz-mention', 'quiz-chancellor']), [], configuration)).toEqual([
      'intro', 'info-disclaimer', 'intro-sound',
      'intro-mention', 'quiz-mention', 'info-mention',
      'intro-chancellor', 'quiz-chancellor', 'reveal-chancellor', 'reveal-chancellor-focus', 'reveal-chancellor-topics',
      'share', 'outro', 'finale',
    ]);
  });

  it('promotes Perfect Match right before the outro only when the edition ships match data', () => {
    const configuration = { version: 1 as const, groups: [{ id: 'quiz-genz' }] };
    const model = quizModel(['quiz-genz']);
    expect(buildActiveSlidePlan(model, [], configuration).slice(-2)).toEqual(['outro', 'finale']);
    expect(buildActiveSlidePlan(model, [], configuration, false, true).slice(-3)).toEqual(['match', 'outro', 'finale']);
    expect(buildActiveSlidePlan(model, [])).not.toContain('match');
    expect(buildActiveSlidePlan(model, [], undefined, false, true).slice(-3)).toEqual(['match', 'outro', 'finale']);
  });
});
