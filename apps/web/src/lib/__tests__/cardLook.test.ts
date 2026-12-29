import { describe, expect, it } from 'vitest';
import { cardTitle, scan } from '../cardLook';
import { fighterArt } from '../server/fighterArt';

describe('cardTitle', () => {
  it.each([
    ['2023 Charizard ex #161', 'Scarlet & Violet Black Star Promos', 'Charizard ex'],
    ['2023 Blastoise ex 151 #9', '151', 'Blastoise ex'],
    ['2026 Eevee 30th Celebration #118', '30th Celebration', 'Eevee'],
    ['2023 Camerupt Obsidian Flames #148/197', 'Obsidian Flames', 'Camerupt'],
    ['Charizard VMAX PSA 10 #20/189', null, 'Charizard VMAX'],
    ["Team Rocket's Meowth", null, "Team Rocket's Meowth"],
    ['1999 #4', null, '1999'], // nothing but a year and a number: never an empty title
  ])('%s', (name, set, title) => expect(cardTitle(name, set)).toBe(title));
});

describe('scan', () => {
  const art = 'https://images.pokemontcg.io/me1/1_hires.png';
  const want = `/api/cardimg?w=480&u=${encodeURIComponent(art)}`;
  it('goes through our proxy, unwrapping the Helius CDN', () => {
    expect(scan(art, 480)).toBe(want);
    expect(scan(`https://cdn.helius-rpc.com/cdn-cgi/image//${art}`, 480)).toBe(want);
    expect(scan('/api/cardimg?u=x', 720)).toBe('/api/cardimg?u=x&w=720');
    expect(scan('data:image/png;base64,AA', 480)).toBe('data:image/png;base64,AA');
  });
});

describe('fighterArt', () => {
  it('finds a species, its regional form, and nothing else', () => {
    expect(fighterArt('charizard')).toMatch(/\/home\/6\.png$/);
    expect(fighterArt('raichualola')).toMatch(/\/home\/10100\.png$/);
    for (const bad of ['', '../../etc/passwd', 'constructor', 'https://evil.example/x', 'agumon']) expect(fighterArt(bad)).toBeNull();
  });
});
