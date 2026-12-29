import { useQuery } from '@tanstack/react-query';
import { useEffect, type CSSProperties } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { SEO } from '@/components/seo/SEO';
import { weekMeta } from '@/components/seo/route-meta';
import { getPartyTone } from '@/lib/party-colors';
import { cn } from '@/lib/utils';
import { SpeechArc } from './SpeechArc';
import {
  OUTCOME, dayAndMonth, debateOutcome, decisionSources, describeVote, drucksacheUrl, monthAndYear, partyName, sortPositions, weekIndexQuery, weekQuery, weekRange, weekday,
  type Debate, type Decision, type Position, type Tone, type Week, type WeekEntry,
} from './woche-data';
import './woche.css';

const SURFACES = ['pink', 'deep', 'violet'] as const;
const surfaceOf = (index: number) => SURFACES[index % SURFACES.length];
const anchor = (debate: Debate) => `debatte-${debate.id.replace(/\W/g, '-')}`;

function Outcome({ label, tone }: { label: string; tone: Tone }) {
  return <span className={cn('woche-pill', `woche-pill--${tone}`)}>{label}</span>;
}

function VoteBar({ decision }: { decision: Decision }) {
  const { ja, nein, enthaltung } = decision.stimmen!;
  const total = ja + nein + enthaltung;
  // On a recommendation to reject, a "yes" is a vote against the motion.
  const parts = [
    { count: ja, label: decision.ablehnung_empfohlen ? 'für die Ablehnung' : 'dafür' },
    { count: nein, label: 'dagegen' },
    { count: enthaltung, label: 'enthalten' },
  ];
  return (
    <>
      <div className="woche-bar" aria-hidden="true">
        {parts.map(part => <span key={part.label} style={{ width: `${(part.count / total) * 100}%` }}>{part.count / total >= 0.11 && part.count}</span>)}
      </div>
      <ul className="woche-bar__key">
        {parts.map(part => <li key={part.label}>{part.count} {part.label}</li>)}
      </ul>
    </>
  );
}

function Decisions({ decisions }: { decisions: Decision[] }) {
  return (
    <ul className="woche-decisions" data-surface="light">
      {decisions.map((decision, index) => {
        const vote = describeVote(decision);
        const sources = decisionSources(decision);
        return (
          <li key={index}>
            <Outcome {...OUTCOME[decision.ausgang]} />
            <h3>{decision.gegenstand}</h3>
            {vote && <p>{vote}</p>}
            {decision.stimmen && <VoteBar decision={decision} />}
            {sources.length > 0 && (
              <p className="woche-sources">
                {sources.map(({ label, number }) => <a key={number} href={drucksacheUrl(number)}>{label} {number}</a>)}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Positions({ positions, ground, label, level: Heading }: { positions: Position[]; ground: 'light' | 'dark'; label: string; level: 'h4' | 'h5' }) {
  return (
    // Phones scroll the cards sideways, so the list needs keyboard focus.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    <div className="woche-positions" role="region" aria-label={label} tabIndex={0}>
      <ul>
        {sortPositions(positions).map(({ fraktion, position, beleg }) => (
          <li key={fraktion} data-surface={ground === 'light' ? 'light' : 'ink'} style={{ '--party': fraktion === 'Bundesregierung' ? 'var(--surface-accent)' : getPartyTone(fraktion, ground) } as CSSProperties}>
            <Heading>{partyName(fraktion)}</Heading>
            <p>{position}</p>
            <figure>
              <blockquote>„{beleg.zitat}“</blockquote>
              <figcaption>{beleg.person}</figcaption>
            </figure>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Highlight({ debate, day, index }: { debate: Debate; day: string; index: number }) {
  return (
    <section id={anchor(debate)} data-surface={surfaceOf(index)} className="woche-band woche-highlight" aria-labelledby={`${anchor(debate)}-titel`}>
      <div className="woche-inner">
        <p className="ds-note">{weekday(day)}, {dayAndMonth(day)} · {debate.reden} Reden</p>
        <div className="woche-highlight__top">
          <div>
            <h2 id={`${anchor(debate)}-titel`} className="ds-display ds-display--lg">{debate.titel}</h2>
            <p className="ds-lead">{debate.worum_es_ging}</p>
          </div>
          {debate.beschluesse.length > 0 && <Decisions decisions={debate.beschluesse} />}
        </div>
        <h3 className="woche-label">Die Positionen</h3>
        <Positions positions={debate.positionen} ground="light" label={`Positionen: ${debate.titel}`} level="h4" />
      </div>
    </section>
  );
}

function DebateRow({ debate }: { debate: Debate }) {
  return (
    <details className="woche-row" data-surface="card">
      <summary>
        <span>{debate.thema}</span>
        <Outcome {...debateOutcome(debate)} />
      </summary>
      <div className="woche-row__body">
        <p>{debate.worum_es_ging}</p>
        {debate.beschluesse.length > 0 && <Decisions decisions={debate.beschluesse} />}
        <Positions positions={debate.positionen} ground="dark" label={`Positionen: ${debate.thema}`} level="h5" />
      </div>
    </details>
  );
}

function Archive({ weeks, current }: { weeks: WeekEntry[]; current: string }) {
  const months = [...new Set(weeks.map(week => monthAndYear(week.tage[0])))];
  return (
    <section data-surface="deep" className="woche-band" id="archiv" aria-labelledby="archiv-titel">
      <div className="woche-inner">
        <h2 id="archiv-titel" className="ds-display ds-display--lg">Alle Wochen</h2>
        {months.map(month => (
          <div key={month} className="woche-day">
            <h3 className="woche-day__name">{month}</h3>
            <ul className="woche-archive">
              {weeks.filter(week => monthAndYear(week.tage[0]) === month).map(week => (
                <li key={week.von}>
                  <Link to={`/woche/${week.von}`} aria-current={week.von === current ? 'page' : undefined} data-surface="card">
                    <strong>{weekRange(week.tage)}</strong>
                    <span>{week.themen.join(' · ')}</span>
                    <span className="ds-note">{week.debatten} Debatten</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

function WeekView({ week, weeks }: { week: Week; weeks: WeekEntry[] }) {
  const byId = new Map(week.debatten.map(debate => [debate.id, debate]));
  const dayOf = (debate: Debate) => week.sitzungen.find(session => debate.id.startsWith(`${session.nummer}#`))!.datum;
  const days = week.sitzungen.map(session => {
    const debates = week.debatten.filter(debate => debate.id.startsWith(`${session.nummer}#`));
    return { ...session, debates, speeches: debates.reduce((sum, debate) => sum + debate.reden, 0) };
  });
  const highlights = week.schwerpunkte.map(id => byId.get(id)!);

  return (
    <>
      <section data-surface="ink" className="woche-band woche-hero">
        <div className="woche-inner">
          <div className="woche-hero__top">
            <div>
              <h1 className="ds-display ds-display--xl">Die Woche im <span className="text-display-accent">Bundestag</span></h1>
              <p className="woche-date">{weekRange(week.sitzungen.map(session => session.datum))}</p>
              <p className="ds-lead">Worüber gestritten und was beschlossen wurde. Jede Position ist mit einem Zitat aus dem Plenarprotokoll belegt.</p>
            </div>
            <SpeechArc days={days.map(day => ({ label: weekday(day.datum), speeches: day.speeches }))} debates={week.debatten.length} />
          </div>
          <nav aria-label="Die wichtigsten Debatten">
            <ol className="woche-toc">
              {highlights.map((debate, index) => (
                <li key={debate.id}>
                  <a href={`#${anchor(debate)}`} data-surface={surfaceOf(index)}>
                    {debate.titel}
                    <span>{debateOutcome(debate).label}</span>
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        </div>
      </section>

      {highlights.map((debate, index) => <Highlight key={debate.id} debate={debate} day={dayOf(debate)} index={index} />)}

      <section data-surface="ink" className="woche-band" id="debatten" aria-labelledby="debatten-titel">
        <div className="woche-inner">
          <h2 id="debatten-titel" className="ds-display ds-display--lg">Alle <span className="text-display-accent">Debatten</span></h2>
          {days.filter(day => day.debates.length > 0).map(day => (
            <div key={day.nummer} className="woche-day">
              <h3 className="woche-day__name">{weekday(day.datum)}<span>{dayAndMonth(day.datum)}</span></h3>
              <div>{day.debates.map(debate => <DebateRow key={debate.id} debate={debate} />)}</div>
            </div>
          ))}
        </div>
      </section>

      {weeks.length > 1 && <Archive weeks={weeks} current={week.von} />}

      <section data-surface="light" className="woche-band" aria-labelledby="methode-titel">
        <div className="woche-inner">
          <h2 id="methode-titel" className="ds-display ds-display--md">So entsteht der Text</h2>
          <div className="woche-method">
            <div>
              <h3>KI schreibt, das Protokoll belegt</h3>
              <p>Ein Sprachmodell fasst die Plenarprotokolle zusammen. Jede Position braucht ein wörtliches Zitat aus der Rede, jeder Beschluss eines der Sitzungsleitung. Ohne passendes Zitat fällt die Aussage weg. Fehler und Lücken sind trotzdem möglich.</p>
            </div>
            <div>
              <h3>Was fehlt</h3>
              <p>
                {week.unvollstaendig.map(gap => {
                  const [id, label] = gap.split(': ');
                  const day = week.sitzungen.find(session => id.startsWith(`${session.nummer}#`));
                  return `Die maschinenlesbare Fassung des Protokolls vom ${day && dayAndMonth(day.datum)} bricht bei ${label} ab, dieser und spätere Punkte fehlen. `;
                })}
                Fragestunden und Punkte ohne Aussprache sind nicht enthalten.
              </p>
            </div>
            <div>
              <h3>Zum Nachlesen</h3>
              <p>Die Drucksachen sind direkt beim Beschluss verlinkt.</p>
              <ul>
                {week.sitzungen.map(({ nummer, datum }) => {
                  const [period, number] = nummer.split('/');
                  return <li key={nummer}><a href={`https://dserver.bundestag.de/btp/${period}/${period}${number.padStart(3, '0')}.pdf`}>Protokoll vom {dayAndMonth(datum)}</a></li>;
                })}
              </ul>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

export function WochePage() {
  const { von } = useParams();
  const { hash } = useLocation();
  const index = useQuery(weekIndexQuery);
  const id = von ?? index.data?.[0]?.von;
  const week = useQuery({ ...weekQuery(id ?? ''), enabled: !!id && !!index.data?.some(entry => entry.von === id) });
  const entry = index.data?.find(item => item.von === id);
  const missing = index.isSuccess && !entry;
  const ready = week.isSuccess;

  // The target only exists once the data is there, so the browser's own jump came too early.
  useEffect(() => {
    if (ready && hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [ready, hash]);

  return (
    <div className="woche" data-surface="ink">
      <SEO {...weekMeta(entry)} canonicalUrl={von ? `/woche/${von}` : '/woche'} noIndex={missing} />
      {week.data && index.data
        ? <WeekView key={week.data.von} week={week.data} weeks={index.data} />
        : (
          <div className="woche-band woche-state">
            <div className="woche-inner">
              <h1 className="ds-display ds-display--lg">Die Woche im Bundestag</h1>
              <p className="ds-lead" role="status">
                {missing ? 'Für diese Woche gibt es keine Zusammenfassung.' : index.isError || week.isError ? 'Die Daten sind gerade nicht erreichbar. Bitte versuche es später erneut.' : 'Wird geladen …'}
              </p>
              {missing && von && <Link to="/woche" className="ds-button ds-button--contrast">Zur neuesten Woche</Link>}
            </div>
          </div>
        )}
    </div>
  );
}
