import { describe, expect, it } from 'vitest';
import { blowFirst, emptyField, interpret, moveInfo } from '../battlePlayer';
import { payout } from '../payout';

/** Plays lines into a field where Charizard (yours) faces Mewtwo, and returns what the last one says. */
function play(...lines: string[]) {
  const field = emptyField();
  const all = ['|switch|p1a: Charizard|Charizard, L61, M|200/200', '|switch|p2a: Mewtwo|Mewtwo, L70|100/100', ...lines];
  return { ...all.map((l) => interpret(l, field, 'p1')).at(-1)!, field };
}

describe('battle playback', () => {
  it('gives a move its own look, or the usual one of its type', () => {
    expect(moveInfo('Dragon Claw')).toEqual({ type: 'Dragon', look: 'slash' });
    expect(moveInfo('Hydro Pump')).toEqual({ type: 'Water', look: 'stream' });
    expect(moveInfo('No Such Move')).toEqual({ type: 'Normal', look: 'strike' });
  });

  it('shows the blow before saying how well it worked, and harder for it', () => {
    const lines = ['|-supereffective|p2a: Mewtwo', '|-crit|p2a: Mewtwo', '|-damage|p2a: Mewtwo|40/100', '|turn|2'];
    expect(blowFirst(lines)).toBeCloseTo(1.69);
    expect(lines).toEqual(['|-damage|p2a: Mewtwo|40/100', '|-supereffective|p2a: Mewtwo', '|-crit|p2a: Mewtwo', '|turn|2']);
    const waiting = ['|-supereffective|p2a: Mewtwo']; // its damage hasn't arrived yet
    expect([blowFirst(waiting), blowFirst([]), waiting.length]).toEqual([1, 1, 1]);
  });

  it('tells a blow from other damage', () => {
    expect(play('|-damage|p2a: Mewtwo|40/100').fx).toEqual({ side: 'p2', kind: 'hit' });
    const burn = play('|-damage|p2a: Mewtwo|94/100 brn|[from] brn');
    expect(burn).toMatchObject({ text: 'The opposing Mewtwo is hurt by its burn!', fx: { kind: 'hurt', type: 'Fire' } });
    expect(burn.field.active.p2).toMatchObject({ hpPct: 94, status: 'brn' });
  });

  it('says how far a stat went, and shows nothing when it can’t go further', () => {
    expect(play('|-boost|p1a: Charizard|atk|2')).toMatchObject({ text: 'Charizard’s Attack rose sharply!', fx: { side: 'p1', kind: 'up' } });
    expect(play('|-unboost|p2a: Mewtwo|spe|1').text).toBe('The opposing Mewtwo’s Speed fell!');
    expect(play('|-boost|p1a: Charizard|atk|0')).toMatchObject({ text: 'Charizard’s Attack won’t go any higher!', fx: undefined });
  });

  it('starts the weather once and clears it', () => {
    expect(play('|-weather|RainDance')).toMatchObject({ text: 'It started to rain!', field: { weather: 'Water' } });
    expect(play('|-weather|RainDance', '|-weather|RainDance|[upkeep]').text).toBeUndefined();
    expect(play('|-weather|RainDance', '|-weather|none')).toMatchObject({ text: 'The sky cleared.', field: { weather: '' } });
  });
});

it('pays the winner both stakes less 2.5%, to the lamport', () => {
  expect(payout(0.05)).toEqual({ pot: 0.1, fee: 0.0025, winner: 0.0975 });
  expect(payout(0.000000001)).toEqual({ pot: 2e-9, fee: 0, winner: 2e-9 }); // the fee rounds down
});
