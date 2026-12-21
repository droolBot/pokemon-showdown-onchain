import { describe, expect, it } from 'vitest';
import { SPACE, describeTurns, encodeTurns } from '../battleText.js';

const log = [
  '|player|p1|Wa11etOne||', '|player|p2|Wa11etTwo||', '|teampreview', '|start',
  '|switch|p1a: Zard|Charizard, L80, M|297/297', '|switch|p2a: Garchomp|Garchomp, L80, F|357/357', '|turn|1',
  '|move|p2a: Garchomp|Earthquake|p1a: Zard', '|-immune|p1a: Zard', '|move|p1a: Zard|Dragon Claw|p2a: Garchomp', '|-damage|p2a: Garchomp|106/357', '|turn|2',
  '|cant|p2a: Garchomp|par', '|move|p1a: Zard|Dragon Claw|p2a: Garchomp', '|faint|p2a: Garchomp', '|switch|p2a: Mew|Mew, L80|341/341', '|turn|3',
  '|win|Wa11etTwo',
];

describe('the battle in words', () => {
  it('tells every turn once it is over, without HP or nicknames', () => {
    const turns = [
      'P1 sent out Charizard. P2 sent out Garchomp',
      'P2 Garchomp used Earthquake. P1 Charizard used Dragon Claw',
      "P2 Garchomp couldn't move. P1 Charizard used Dragon Claw. P2 Garchomp fainted. P2 sent out Mew",
    ];
    expect(describeTurns(log.slice(0, -1))).toEqual(turns);
    expect(describeTurns(log)).toEqual([...turns, 'P2 won']);
    expect(describeTurns([...log.slice(0, -1), '|tie'])).toEqual([...turns, 'Tie']);
  });

  it('keeps what is already written when a battle outgrows the record', () => {
    const long = Array.from({ length: 400 }, (_, i) => `P1 Charizard used Flamethrower. P2 Garchomp used Earthquake ${i}`);
    const full = encodeTurns(long);
    expect(Buffer.concat(full).length).toBeLessThanOrEqual(SPACE);
    expect(full.length).toBeGreaterThan(130);
    // the turns before the cut are the ones an earlier write sent, so the record never needs rewriting
    expect(encodeTurns(long.slice(0, full.length - 1))).toEqual(full.slice(0, -1));
    expect(encodeTurns([...long, 'one more'])).toEqual(full);
  });
});
