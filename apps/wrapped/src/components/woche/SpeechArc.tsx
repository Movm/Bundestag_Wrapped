const ROWS = 10;
const RADII = Array.from({ length: ROWS }, (_, row) => 150 + row * 14.6);
const RADII_SUM = RADII.reduce((sum, radius) => sum + radius, 0);
const COLORS = ['var(--color-wr-pink)', '#8d55ff', '#ffffff', 'var(--color-wr-lilac)', 'var(--color-wr-mint)'];

/** Seats of a half circle, ordered from left to right. */
function seats(count: number): { x: number; y: number }[] {
  let left = count;
  return RADII.flatMap((radius, row) => {
    const inRow = row === ROWS - 1 ? left : Math.round((count * radius) / RADII_SUM);
    left -= inRow;
    return Array.from({ length: inRow }, (_, seat) => ({ share: inRow > 1 ? seat / (inRow - 1) : 0.5, radius }));
  })
    .sort((a, b) => a.share - b.share || a.radius - b.radius)
    .map(({ share, radius }) => ({ x: 300 - radius * Math.cos(Math.PI * share), y: 300 - radius * Math.sin(Math.PI * share) }));
}

/** The plenary as dots: one per speech of the week, coloured by day. */
export function SpeechArc({ days, debates }: { days: { label: string; speeches: number }[]; debates: number }) {
  const total = days.reduce((sum, day) => sum + day.speeches, 0);
  const colors = days.flatMap((day, index) => Array<string>(day.speeches).fill(COLORS[index % COLORS.length]));
  return (
    <figure className="woche-arc">
      <div className="woche-arc__plot">
        <svg viewBox="0 0 600 312" aria-hidden="true">
          {seats(total).map(({ x, y }, index) => <circle key={index} cx={x.toFixed(1)} cy={y.toFixed(1)} r="5" fill={colors[index]} />)}
        </svg>
        <p><strong className="ds-number">{total}</strong> Redebeiträge in {debates} Debatten</p>
      </div>
      <figcaption>
        {days.map((day, index) => (
          <span key={day.label}><i style={{ background: COLORS[index % COLORS.length] }} aria-hidden="true" />{day.label}: {day.speeches}</span>
        ))}
      </figcaption>
    </figure>
  );
}
