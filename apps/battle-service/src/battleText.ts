/**
 * The battle in words, one line per turn: what goes on-chain (magicblock.ts). Line 0 is the leads,
 * line N is turn N, and a turn is only there once it is over. Built from the full log but says
 * only what both players saw: moves, switches and faints, never HP. Species come from the
 * switch-in details, not from the nickname.
 */
export function describeTurns(log: string[]): string[] {
  const out: string[] = [];
  const active: Record<string, string> = {};
  let now: string[] = [];
  const endTurn = () => {
    out.push(now.join('. '));
    now = [];
  };
  for (const line of log) {
    const [, kind, who = '', what = ''] = line.split('|');
    const side = who.slice(0, 2);
    const player = side.toUpperCase();
    const mon = `${player} ${active[side]}`;
    if (kind === 'turn') endTurn();
    else if (kind === 'switch' || kind === 'drag' || kind === 'replace') {
      active[side] = what.split(',')[0]!;
      now.push(kind === 'replace' ? `${player} was really ${active[side]}` : `${player} sent out ${active[side]}`);
    } else if (kind === 'move') now.push(`${mon} used ${what}`);
    else if (kind === 'cant') now.push(`${mon} couldn't move`);
    else if (kind === 'faint') now.push(`${mon} fainted`);
    else if (kind === 'win' || kind === 'tie') {
      const winner = kind === 'win' && ['p1', 'p2'].find((s) => log.some((l) => l.startsWith(`|player|${s}|${who}|`)));
      now.push(winner ? `${winner.toUpperCase()} won` : 'Tie');
      endTurn();
    }
  }
  return out;
}

export const u32 = (n: number) => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; };
export const str = (s: string) => Buffer.concat([u32(Buffer.byteLength(s)), Buffer.from(s)]);

/** Bytes of turns a record holds: MagicBlock commits accounts up to 10,240 bytes and the header takes 185. */
export const SPACE = 10_240 - 185;

/** The turns as a record stores them. About 150 fit; a longer battle ends with a note instead. */
export function encodeTurns(turns: string[]): Buffer[] {
  const lines = turns.map(str);
  const note = str('This battle was longer than a record holds. The full log has the rest');
  let size = 0;
  const cut = lines.findIndex((l) => (size += l.length) > SPACE - note.length);
  return cut < 0 ? lines : [...lines.slice(0, cut), note];
}
