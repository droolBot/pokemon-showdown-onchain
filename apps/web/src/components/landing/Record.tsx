/**
 * One real battle as it stands on Solana, word for word (account 3QsRcH…79ruQU, read 2026-12-30).
 * Turns 1 to 9 are the same two moves, as they were in the battle.
 */
const REPEAT = 'P1 Bulbasaur used Power Whip. P2 Bulbasaur used Solar Beam';
const LINES = [
  'P1 sent out Bulbasaur. P2 sent out Bulbasaur',
  ...Array<string>(10).fill(REPEAT),
  'P1 Bulbasaur used Power Whip. P2 Bulbasaur fainted. P2 sent out Pikachu',
  'P2 Pikachu used Discharge. P1 Bulbasaur used Power Whip',
  'P2 Pikachu used Discharge. P1 Bulbasaur fainted. P1 sent out Bulbasaur',
  'P2 Pikachu used Discharge. P1 Bulbasaur couldn’t move',
  'P2 Pikachu used Discharge. P1 Bulbasaur used Solar Beam',
  'P2 Pikachu used Discharge. P1 Bulbasaur couldn’t move',
  'P2 Pikachu used Discharge. P1 Bulbasaur used Solar Beam',
  'P2 Pikachu used Discharge. P1 Bulbasaur used Solar Beam. P2 Pikachu fainted. P2 sent out Pikachu',
  'P2 Pikachu used Discharge. P1 Bulbasaur used Solar Beam',
  'P2 Pikachu used Discharge. P1 Bulbasaur fainted. P2 won',
];
const RECORD = 'https://explorer.solana.com/address/3QsRcHEZuQYcSRmFwukUcLTmVFCgBMdaoZCpsn79ruQU/anchor-account?cluster=devnet';
const PROOF = 'https://explorer.solana.com/tx/4HBx2F18VcgeTMe8ZqebwKTRJXV1iEt2sBUGJyjGQ37e15oyvg1sbzt1NUdXDN3iHGCtUS2sirMTtDoNrj4ihfgj?cluster=devnet';

export function Record() {
  return (
    <section className="rec jp-pad" aria-labelledby="rec-h">
      <div className="rec-say">
        <h2 id="rec-h" className="lp-h">Every move is written to Solana</h2>
        <p>Each turn is saved in plain words as you play it, through a MagicBlock rollup. When the battle ends, all of it is on chain, so anyone can read what happened and who won.</p>
        <ul>
          <li><a href={RECORD} target="_blank" rel="noopener noreferrer">Read this battle on Solana Explorer</a></li>
          <li><a href={PROOF} target="_blank" rel="noopener noreferrer">See the transaction that saved it</a></li>
          <li><a href="/docs/battles/battle-record">How the battle record works</a></li>
        </ul>
      </div>
      <figure className="rec-doc">
        <figcaption><span>Battle record</span><code>3QsRcH…79ruQU</code></figcaption>
        {/* column-reverse opens it at the end, where the battle is decided */}
        <div className="rec-log" tabIndex={0} role="region" aria-label="The battle, turn by turn">
          <ol start={0}>
            {LINES.map((l, i) => (
              <li key={i} value={i}>{l.split(/(P[12])/).map((t, k) => (t === 'P1' || t === 'P2' ? <b key={k} className={t === 'P1' ? 'is-a' : 'is-b'}>{t}</b> : t))}</li>
            ))}
          </ol>
        </div>
      </figure>
    </section>
  );
}
