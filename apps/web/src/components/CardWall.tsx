import { CardName } from '@/components/CardName';
import { Scan } from '@/components/Scan';
import { EmptyState } from '@/components/ui';
import { cardNumber, type TcgCard, type usePokedex } from '@/lib/usePokedex';

/** What a card search found: the scans side by side, or why there are none. */
export function CardWall({ found, name, onPick }: { found: ReturnType<typeof usePokedex>; name: string; onPick: (card: TcgCard, scan: HTMLElement | null) => void }) {
  const { cards, loading, failed, more, retry } = found;
  if (!cards.length && !loading) {
    return failed
      ? <EmptyState title="The card database didn’t answer" description="It’s a public service and has slow moments." actions={<button type="button" className="btn" onClick={retry}>Try again</button>} />
      : <EmptyState title={name ? `No card called “${name}”` : 'No cards here'} description="Check the spelling, or try a shorter part of the name." />;
  }
  return (
    <>
      <div className="wall" aria-busy={loading}>
        {cards.map((c, i) => (
          <button key={`${c.id}-${i}`} type="button" onClick={(e) => onPick(c, e.currentTarget.querySelector('img'))}>
            <Scan url={c.image} alt="" loading={i < 6 ? 'eager' : 'lazy'} />
            <b><CardName>{c.name}</CardName></b>
            <small>{c.set} {cardNumber(c)}</small>
          </button>
        ))}
        {!cards.length && Array.from({ length: 12 }, (_, i) => <span key={i} className="scan skeleton" />)}
      </div>
      {more && cards.length > 0 && (
        <div className="wall-more">
          {failed && <p className="muted">The card database didn’t answer.</p>}
          <button type="button" className="btn" disabled={loading} onClick={more}>{loading ? 'Loading…' : failed ? 'Try again' : 'Show more'}</button>
        </div>
      )}
    </>
  );
}
