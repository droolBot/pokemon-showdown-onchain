'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { CardWall } from '@/components/CardWall';
import { useSession } from '@/components/Providers';
import { CardName } from '@/components/CardName';
import { Scan } from '@/components/Scan';
import { PageHero, PageShell, SignInGate } from '@/components/ui';
import { apiClient, type DasNetwork, type MockCard } from '@/lib/api';
import { cardTitle, TRY } from '@/lib/cardLook';
import { cardNumber, usePokedex, type TcgCard } from '@/lib/usePokedex';
import '@/components/market/market.css';

const GRADERS = [['', 'Ungraded'], ['PSA', 'PSA'], ['BGS', 'BGS'], ['CGC', 'CGC'], ['SGC', 'SGC']] as const;
const levels = (grade: number) => Math.floor((grade / 10) * 8); // gradeBonus in battle-engine/tables.ts, where an ungraded card counts as a 5
const trait = (c: MockCard, t: string) => c.attributes.find((a) => a.trait_type === t)?.value;

export default function AddCardPage() {
  const { signedIn } = useSession();
  const [mode, setMode] = useState<DasNetwork | null>(null);
  const [q, setQ] = useState('');
  const found = usePokedex(q, 'all', 2);
  const [picked, setPicked] = useState<TcgCard | null>(null);
  const [grader, setGrader] = useState('PSA');
  const [grade, setGrade] = useState(9);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [added, setAdded] = useState<{ id: string; name: string; species: string | null; level?: number } | null>(null);
  const [mine, setMine] = useState<MockCard[]>([]);

  const refresh = useCallback(() => {
    apiClient.listMockCards().then((r) => setMine(r.cards)).catch(() => {});
  }, []);
  useEffect(() => {
    if (!signedIn) return;
    apiClient.getSettings().then((s) => setMode(s.mode)).catch(() => {});
    refresh();
  }, [signedIn, refresh]);

  const pick = (card: TcgCard | null) => {
    setPicked(card);
    setErr(null);
    setAdded(null);
    window.scrollTo(0, 0);
  };

  const add = async () => {
    if (!picked) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await apiClient.addMockCard({
        name: picked.name,
        rarity: picked.rarity ?? undefined,
        year: picked.year ?? undefined,
        set: picked.set ?? undefined,
        cardNumber: picked.number ?? undefined,
        image: picked.thumb || picked.image,
        grade: grader ? String(grade) : undefined,
        gradingCompany: grader,
      });
      const species = r.playable ? r.speciesId : null;
      const level = species ? (await apiClient.assets()).profiles[r.card.assetId]?.level : undefined;
      pick(null);
      setQ('');
      setAdded({ id: r.card.assetId, name: picked.name, species, level });
      refresh();
      window.dispatchEvent(new Event('balance-refresh'));
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'The card wasn’t added. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (assetId: string) => {
    await apiClient.deleteMockCard(assetId).catch(() => {});
    refresh();
  };

  if (!signedIn) return <SignInGate title="Add a card" text="Sign in to try any real card in your collection without buying it." />;
  const locked = !!mode && mode !== 'devnet';

  return (
    <PageShell>
      <PageHero title="Add a card" subtitle="Try any real card without buying it. It gets a level and moves like the others, but it isn’t in your wallet and can’t be wagered." />

      {locked && <p className="alert warn mk-note">You can only add cards on devnet. <Link href="/settings">Change the network</Link></p>}
      {added && (
        <p className={`alert mk-note ${added.species ? 'good' : 'warn'}`} role="status">
          {added.species
            ? <>{added.name} is in your collection{added.level != null && <>, at level {added.level}</>}. <Link href={`/collection?card=${added.id}`}>See how it fights</Link> or <Link href="/team">put it in your team</Link>.</>
            : <>{added.name} is in your collection, but it can’t battle: we don’t know which Pokémon it is.</>}
        </p>
      )}

      {picked ? (
        <section className="ac">
          <Scan url={picked.image} w={720} alt={picked.name} loading="eager" />
          <div className="ac-form">
            <div>
              <h2>{picked.name}</h2>
              <p className="muted">{[`${picked.set ?? ''} ${cardNumber(picked) ?? ''}`.trim(), picked.rarity, picked.year].filter(Boolean).join(', ')}</p>
            </div>
            <div className="segmented" role="group" aria-label="Who graded it">
              {GRADERS.map(([id, label]) => <button key={label} type="button" className={grader === id ? 'on' : ''} aria-pressed={grader === id} onClick={() => setGrader(id)}>{label}</button>)}
            </div>
            {grader && (
              <label className="ac-grade">
                <span>Grade</span><b>{grade}</b>
                <input type="range" min={1} max={10} step={0.5} value={grade} onChange={(e) => setGrade(Number(e.target.value))} />
              </label>
            )}
            <p className="muted">{grader ? `${grader} ${grade}` : 'An ungraded card'} adds {levels(grader ? grade : 5)} to its level. A 10 adds 8.</p>
            {err && <p className="alert danger" role="alert">{err}</p>}
            <div className="row">
              <button type="button" className="btn accent" onClick={() => void add()} disabled={busy || locked}>{busy ? 'Adding…' : 'Add to your collection'}</button>
              <button type="button" className="btn ghost" onClick={() => pick(null)} disabled={busy}>Pick another</button>
            </div>
          </div>
        </section>
      ) : (
        <>
          <label className="search">
            <Search size={20} aria-hidden />
            <input className="input" type="search" enterKeyHint="search" placeholder="Search a Pokémon" value={q} onChange={(e) => setQ(e.target.value)} disabled={locked} aria-label="Search cards by name" />
          </label>
          <div className="picks">{TRY.map((t) => <button key={t} type="button" aria-pressed={q === t} disabled={locked} onClick={() => setQ(q === t ? '' : t)}>{t}</button>)}</div>
          {q.trim().length > 1 && <div className="ac-found"><CardWall found={found} name={q.trim()} onPick={pick} /></div>}
        </>
      )}

      {mine.length > 0 && (
        <section className="ac-mine">
          <h2>Cards you added</h2>
          <div className="tiles">
            {mine.map((c) => (
              <article className="tile" key={c.assetId}>
                <Scan url={c.image} alt={c.name} />
                <div>
                  <strong className="tile-name"><CardName>{cardTitle(c.name)}</CardName></strong>
                  <span className="tile-sub">{trait(c, 'Set') && <span>{trait(c, 'Set')}</span>}{trait(c, 'Grade') && <span>{trait(c, 'Grading Company')} {trait(c, 'Grade')}</span>}</span>
                </div>
                <div className="tile-foot"><button type="button" className="btn sm" onClick={() => void remove(c.assetId)} aria-label={`Remove ${c.name}`}>Remove</button></div>
              </article>
            ))}
          </div>
        </section>
      )}
    </PageShell>
  );
}
