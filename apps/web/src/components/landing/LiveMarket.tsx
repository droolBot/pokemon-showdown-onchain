'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Scan } from '@/components/Scan';
import { cardTitle } from '@/lib/cardLook';

type Offer = { kind: string; ref: string; name: string; image: string; priceLamports: number };
type Sale = { kind: string; ref: string; name: string; image: string; lamports: number; at: string; signature: string };
type Shelf = { offers: Offer[]; sales: Sale[] };

const SHOWN = 5;
const sol = (lamports: number) => (lamports / 1e9).toLocaleString('en-US', { maximumFractionDigits: 3 });
const day = (at: string) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** The market as it is this minute: what is for sale, then what sold last. Nothing to show, no section. */
export function LiveMarket() {
  const [shelf, setShelf] = useState<Shelf | null>(null);
  useEffect(() => {
    let alive = true;
    fetch('/api/market/offers?q=')
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((d: Shelf) => alive && setShelf(d))
      .catch(() => alive && setShelf({ offers: [], sales: [] }));
    return () => { alive = false; };
  }, []);

  const items = shelf && [
    ...shelf.offers.map((o) => ({ key: `o${o.ref}`, name: o.name, image: o.image, price: o.priceLamports, sold: '' })),
    ...shelf.sales.map((s) => ({ key: s.signature, name: s.name, image: s.image, price: s.lamports, sold: day(s.at) })),
  ].slice(0, SHOWN);
  if (items && items.length === 0) return null;
  const selling = !shelf || shelf.offers.length > 0;

  return (
    <section className="lm jp-pad" aria-labelledby="lm-h">
      <div className="lm-head">
        <h2 id="lm-h" className="lp-h">{selling ? 'On the market now' : 'Sold on the market'}</h2>
        <Link href="/market" className="btn">Open the market</Link>
      </div>
      <ul className="lm-row">
        {(items ?? Array.from({ length: SHOWN }, () => null)).map((it, i) => (
          <li key={it?.key ?? i}>
            {it ? (
              <Link href="/market" className="tile">
                <Scan url={it.image} alt="" />
                <span><span className="tile-name">{cardTitle(it.name)}</span>
                  <span className="tile-sub">{it.sold ? `Sold ${it.sold}` : 'For sale'}</span></span>
                <span className="tile-foot"><span className="price">{sol(it.price)} <small>SOL</small></span></span>
              </Link>
            ) : <span className="skeleton lm-wait" />}
          </li>
        ))}
      </ul>
    </section>
  );
}
