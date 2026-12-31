/**
 * The logo. The mark is one card split by a bolt into an S: your half warm, theirs cool. In the word every
 * letter is a card of the same height with slots cut into it, and the first one is the mark.
 */
export const LETTERS: readonly { x: number; w: number; d: readonly string[] }[] = [
  { x: 0, w: 160, d: ['M0 28A28 28 0 0 1 28 0L132 0A28 28 0 0 1 160 28L160 62L61 62A5 5 0 0 0 56 67L56 77A5 5 0 0 0 61 82L88.62 82A3 3 0 0 1 90.74 87.12L35.86 142L0 142Z', 'M160 196A28 28 0 0 1 132 224L28 224A28 28 0 0 1 0 196L0 162L99 162A5 5 0 0 0 104 157L104 147A5 5 0 0 0 99 142L71.38 142A3 3 0 0 1 69.26 136.88L124.14 82L160 82Z'] },
  { x: 174, w: 160, d: ['M174 8A8 8 0 0 1 182 0L244 0L244 81A5 5 0 0 0 249 86L259 86A5 5 0 0 0 264 81L264 0L326 0A8 8 0 0 1 334 8L334 216A8 8 0 0 1 326 224L264 224L264 143A5 5 0 0 0 259 138L249 138A5 5 0 0 0 244 143L244 224L182 224A8 8 0 0 1 174 216Z'] },
  { x: 348, w: 160, d: ['M348 36A36 36 0 0 1 384 0L472 0A36 36 0 0 1 508 36L508 188A36 36 0 0 1 472 224L384 224A36 36 0 0 1 348 188ZM438 63A5 5 0 0 0 433 58L423 58A5 5 0 0 0 418 63L418 161A5 5 0 0 0 423 166L433 166A5 5 0 0 0 438 161Z'] },
  { x: 522, w: 212, d: ['M522 8A8 8 0 0 1 530 0L580 0L580 145A5 5 0 0 0 585 150L595 150A5 5 0 0 0 600 145L600 0L656 0L656 145A5 5 0 0 0 661 150L671 150A5 5 0 0 0 676 145L676 0L726 0A8 8 0 0 1 734 8L734 188A36 36 0 0 1 698 224L638 224L638 165A5 5 0 0 0 633 160L623 160A5 5 0 0 0 618 165L618 224L558 224A36 36 0 0 1 522 188Z'] },
  { x: 748, w: 160, d: ['M748 8A8 8 0 0 1 756 0L860 0A48 48 0 0 1 908 48L908 176A48 48 0 0 1 860 224L756 224A8 8 0 0 1 748 216ZM838 63A5 5 0 0 0 833 58L823 58A5 5 0 0 0 818 63L818 161A5 5 0 0 0 823 166L833 166A5 5 0 0 0 838 161Z'] },
  { x: 922, w: 160, d: ['M922 36A36 36 0 0 1 958 0L1046 0A36 36 0 0 1 1082 36L1082 188A36 36 0 0 1 1046 224L958 224A36 36 0 0 1 922 188ZM1012 63A5 5 0 0 0 1007 58L997 58A5 5 0 0 0 992 63L992 161A5 5 0 0 0 997 166L1007 166A5 5 0 0 0 1012 161Z'] },
  { x: 1096, w: 212, d: ['M1096 8A8 8 0 0 1 1104 0L1154 0L1154 145A5 5 0 0 0 1159 150L1169 150A5 5 0 0 0 1174 145L1174 0L1230 0L1230 145A5 5 0 0 0 1235 150L1245 150A5 5 0 0 0 1250 145L1250 0L1300 0A8 8 0 0 1 1308 8L1308 188A36 36 0 0 1 1272 224L1212 224L1212 165A5 5 0 0 0 1207 160L1197 160A5 5 0 0 0 1192 165L1192 224L1132 224A36 36 0 0 1 1096 188Z'] },
  { x: 1322, w: 176, d: ['M1322 8A8 8 0 0 1 1330 0L1430 0L1430 137A5 5 0 0 0 1435 142L1445 142A5 5 0 0 0 1450 137L1450 0L1490 0A8 8 0 0 1 1498 8L1498 216A8 8 0 0 1 1490 224L1390 224L1390 87A5 5 0 0 0 1385 82L1375 82A5 5 0 0 0 1370 87L1370 224L1330 224A8 8 0 0 1 1322 216Z'] },
];
export const WORD_W = 1498;
const HIGH = 224;

const Shapes = ({ of }: { of: (typeof LETTERS)[number] }) => of.d.map((d, i) => <path key={i} d={d} fillRule="evenodd" className={of.d.length > 1 ? (i ? 'is-b' : 'is-a') : undefined} />);

/** One letter of the word on its own; the first one is the mark. */
export function Letter({ i = 0, height, className = 'mark' }: { i?: number; height?: number; className?: string }) {
  const l = LETTERS[i]!;
  return <svg className={className} viewBox={`${l.x} 0 ${l.w} ${HIGH}`} width={height && Math.round((height * l.w) / HIGH)} height={height} aria-hidden><Shapes of={l} /></svg>;
}

/** The whole name. Its width is its parent's. */
export function Logo() {
  return (
    <span className="logo" role="img" aria-label="Pokémon Showdown Onchain">
      <span aria-hidden>Pokémon</span>
      <svg viewBox={`0 0 ${WORD_W} ${HIGH}`} aria-hidden>{LETTERS.map((l) => <g key={l.x}><Shapes of={l} /></g>)}</svg>
      <span aria-hidden>Onchain</span>
    </span>
  );
}
