import { describe, expect, it } from 'vitest';
import { debateOutcome, describeVote, sortPositions, weekRange, type Debate, type Decision } from './woche-data';

const decision = (gegenstand: string, ausgang: Decision['ausgang']): Decision => ({ gegenstand, ausgang, zitat: '' });
const outcome = (...beschluesse: Decision[]) => debateOutcome({ beschluesse } as Debate).label;

describe('week data', () => {
  it('writes the sitting days as a range', () => {
    expect(weekRange(['2026-12-16', '2026-12-17', '2026-12-18'])).toBe('16. bis 18. Dezember 2026');
    expect(weekRange(['2026-03-30', '2026-04-01'])).toBe('30. März bis 1. April 2026');
    expect(weekRange(['2026-03-26'])).toBe('26. März 2026');
  });

  it('labels a debate by its law, by a shared outcome, or as mixed', () => {
    expect(outcome()).toBe('Ohne Beschluss');
    expect(outcome(decision('Gesetzentwurf der Bundesregierung', 'angenommen'), decision('Antrag der Grünen', 'abgelehnt'))).toBe('Gesetz angenommen');
    expect(outcome(decision('Gesetzentwurf der Grünen', 'abgelehnt'), decision('Antrag der Linken', 'abgelehnt'))).toBe('Abgelehnt');
    expect(outcome(decision('Antrag der Grünen', 'überwiesen'), decision('Antrag der Linken', 'abgelehnt'))).toBe('Mehrere Beschlüsse');
  });

  it('names only the sides that exist', () => {
    expect(describeVote({ ...decision('Antrag', 'abgelehnt'), dafuer: ['GRÜNE', 'DIE LINKE'], dagegen: ['CDU/CSU', 'SPD', 'AfD'], enthalten: [] }))
      .toBe('Dafür: Grüne und Die Linke. Dagegen: CDU/CSU, SPD und AfD.');
    expect(describeVote(decision('Antrag', 'überwiesen'))).toBe('');
  });

  it('puts the government first and keeps one order for the factions', () => {
    const positions = ['DIE LINKE', 'SPD', 'Bundesregierung', 'fraktionslos', 'CDU/CSU'].map(fraktion => ({ fraktion, position: '', beleg: { rede: '', person: '', zitat: '' } }));
    expect(sortPositions(positions).map(p => p.fraktion)).toEqual(['Bundesregierung', 'CDU/CSU', 'SPD', 'DIE LINKE', 'fraktionslos']);
  });
});
