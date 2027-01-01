import { describe, expect, it, vi } from 'vitest';
import { normalizeCardName } from '@battler/card-parser';
import { buildTeam, deriveBattleProfile } from '@battler/battle-engine';
import type { CardAttributes, SettlementProvider } from '@battler/core';
import { antiCheat } from '@battler/repositories';
import { RoomManager, type IO, type IOSocket } from '../room.js';

process.env.RECONNECT_WINDOW_SECONDS = '1'; // read when the first room is made
vi.mock('@battler/repositories', () => ({
  antiCheat: { flagAndMaybeSuspend: vi.fn() },
  matches: { saveBattleLog: vi.fn(), recordResult: vi.fn() },
  users: { rateBattle: vi.fn() },
}));

const pastTheWindow = () => new Promise((r) => setTimeout(r, 1300));
const inTime = () => new Promise((r) => setTimeout(r, 500));

/** A browser tab: its connection, and what the server sent it by event. */
function tab() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const got: Record<string, any[]> = {};
  const emit = (event: string, payload: unknown) => { (got[event] ??= []).push(payload); };
  return { got, socket: { emit, join: () => {} } as unknown as IOSocket };
}

/** Ash and Gary on turn 1, each with one tab open. */
async function battle(id: string, ashTeam = ['Snorlax']) {
  const team = async (names: string[]) => buildTeam((await Promise.all(names.map((n) => deriveBattleProfile(id, normalizeCardName(n), { rarity: 'Rare' } as CardAttributes)))).map((d) => d.profile));
  const settlement = { settle: vi.fn(async () => ({ applied: false })), refund: vi.fn() };
  const rooms = new RoomManager({ to: () => ({ emit: () => {} }) } as unknown as IO, settlement as unknown as SettlementProvider);
  const room = await rooms.create({ id, matchId: id, p1Pubkey: 'ash', p2Pubkey: 'gary', p1Team: await team(ashTeam), p2Team: await team(['Snorlax']), wager: { type: 'none' } });
  const [ash, gary] = [tab(), tab()];
  rooms.attach(id, 'ash', ash.socket);
  rooms.attach(id, 'gary', gary.socket);
  const play = async (...who: string[]) => { for (const w of who) await rooms.submitChoice(w, id, 'default'); };
  await vi.waitFor(() => expect([ash, gary].every((t) => t.got['battle:request'])).toBe(true));
  await play('ash', 'gary'); // who goes first
  await vi.waitFor(() => expect(ash.got['battle:request']!.at(-1).request.active).toBeTruthy());
  return { rooms, room, ash, gary, play, settlement };
}

describe('losing the connection in a battle', () => {
  it.concurrent('back in time: the whole battle so far, and the same choice to make', async () => {
    const { rooms, room, ash, play } = await battle('in-time');
    rooms.detach('ash', ash.socket);
    await inTime();
    const back = tab();
    expect(rooms.get(rooms.roomIdForPubkey('ash')!)!.running).toBe(true);
    rooms.attach(room.id, 'ash', back.socket);
    expect(Object.keys(back.got)).toEqual(['battle:cast', 'battle:protocol', 'battle:request', 'battle:turn']);
    expect(back.got['battle:request']).toEqual([ash.got['battle:request']!.at(-1)]);
    expect(back.got['battle:protocol']![0].lines).toEqual(ash.got['battle:protocol']!.flatMap((p) => p.lines));
    expect(back.got['battle:turn']![0].turn).toBe(1);

    await pastTheWindow();
    expect(room.running).toBe(true);
    await play('ash');
    const again = tab(); // reloaded after choosing: nothing to choose until Gary has
    rooms.attach(room.id, 'ash', again.socket);
    expect(again.got['battle:request']![0].request).toMatchObject({ wait: true, side: { id: 'p1' } });
    await play('gary');
    await vi.waitFor(() => expect(again.got['battle:request']!.at(-1).request).toMatchObject({ active: [{}] }));
  });

  it.concurrent('an old connection noticed dead after the new one joined, or a second tab closed, costs nothing', async () => {
    const { rooms, room, ash, play } = await battle('two-tabs');
    const [back, second, lobby] = [tab(), tab(), tab()];
    rooms.attach(room.id, 'ash', back.socket);
    rooms.detach('ash', ash.socket); // the old one
    rooms.attach(room.id, 'ash', second.socket);
    rooms.detach('ash', second.socket);
    rooms.detach('ash', lobby.socket); // never joined the battle
    await pastTheWindow();
    expect(room.running).toBe(true);
    const requests = back.got['battle:request']!.length;
    await play('ash', 'gary');
    await vi.waitFor(() => expect(back.got['battle:request']!.length).toBeGreaterThan(requests));
  });

  it.concurrent('back too late: forfeited, and told so', async () => {
    const { rooms, room, ash } = await battle('too-late');
    rooms.detach('ash', ash.socket);
    await pastTheWindow();
    expect(room.running).toBe(false);
    expect(vi.mocked(antiCheat.flagAndMaybeSuspend).mock.calls).toEqual([['ash', 'disconnect_forfeit_pattern', 'too-late', { reason: 'disconnect' }]]);
    const back = tab();
    rooms.attach(room.id, 'ash', back.socket);
    expect(back.got['battle:end']).toEqual([{ roomId: room.id, matchId: 'too-late', winner: 'gary', reason: 'normal' }]);
  });
});

describe('the turn timer runs out', () => {
  it.concurrent.each(['nothing', 'pass'])('on a player who has to send out the next Pokémon and sent %s: they lose', async (sent) => {
    const { rooms, room, ash, play, settlement } = await battle(`faint-${sent}`, ['Magikarp', 'Snorlax']);
    const requests = ash.got['battle:request']!;
    while (!requests.at(-1).request.forceSwitch) { // until the Magikarp has fainted
      const n = requests.length;
      await play('ash', 'gary');
      await vi.waitFor(() => expect(requests.length).toBeGreaterThan(n));
    }
    if (sent === 'pass') {
      await rooms.submitChoice('ash', room.id, 'pass');
      await vi.waitFor(() => expect(ash.got['battle:protocol']!.at(-1).lines[0]).toContain('|error|[Invalid choice]'));
    }
    room['onTurnTimeout']();
    await vi.waitFor(() => expect(settlement.settle).toHaveBeenCalledWith(expect.objectContaining({ winner: 'gary', loser: 'ash' })));
    expect(settlement.refund).not.toHaveBeenCalled();
  });

  it.concurrent('on both: a tie, and the stakes go back', async () => {
    const { room, settlement } = await battle('both-idle');
    room['onTurnTimeout']();
    await vi.waitFor(() => expect(settlement.refund).toHaveBeenCalledWith('both-idle'));
    expect(settlement.settle).not.toHaveBeenCalled();
  });
});
