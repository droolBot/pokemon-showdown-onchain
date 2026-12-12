import { describe, it, expect } from 'vitest';
import { generateKeyPairSync } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { verifyPrivyLogin } from '../privy.js';

const APP = 'test-app';
const trusted = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const other = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const opts = { appId: APP, keyFor: async () => trusted.publicKey };
const WALLET = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU';

const sign = (claims: object, o: jwt.SignOptions = {}, key = trusted.privateKey) =>
  jwt.sign({ sid: 's1', ...claims }, key, { algorithm: 'ES256', issuer: 'privy.io', audience: APP, subject: 'did:privy:u1', expiresIn: 600, ...o });
const idToken = (accounts: object[], o: jwt.SignOptions = {}) => sign({ linked_accounts: JSON.stringify(accounts) }, o);
const access = sign({});
const withWallet = idToken([{ type: 'email', address: 'Ash@Example.com' }, { type: 'wallet', chain_type: 'solana', address: WALLET, wallet_client_type: 'privy' }]);

describe('verifyPrivyLogin', () => {
  it('accepts a valid pair and reads the Solana wallet and email', async () => {
    expect(await verifyPrivyLogin(access, withWallet, opts)).toEqual({ userId: 'did:privy:u1', solanaWallets: [WALLET], email: 'ash@example.com' });
  });

  it('refuses a token signed by another key (forged)', async () => {
    await expect(verifyPrivyLogin(sign({}, {}, other.privateKey), withWallet, opts)).rejects.toMatchObject({ status: 401 });
  });

  it('refuses an expired token', async () => {
    await expect(verifyPrivyLogin(sign({}, { expiresIn: -10 }), withWallet, opts)).rejects.toMatchObject({ status: 401, message: 'privy token expired' });
  });

  it('refuses another app, another issuer, alg none and HS256 with the public key', async () => {
    const pub = trusted.publicKey.export({ type: 'spki', format: 'pem' });
    const none = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from(JSON.stringify({ sub: 'did:privy:u1', iss: 'privy.io', aud: APP })).toString('base64url')}.`;
    for (const bad of [
      sign({}, { audience: 'other-app' }),
      sign({}, { issuer: 'evil.io' }),
      none,
      jwt.sign({ sub: 'did:privy:u1', iss: 'privy.io', aud: APP }, pub, { algorithm: 'HS256' }),
    ]) {
      await expect(verifyPrivyLogin(bad, withWallet, opts)).rejects.toMatchObject({ status: 401 });
    }
  });

  it("refuses an identity token for another user", async () => {
    const theirs = sign({ linked_accounts: JSON.stringify([{ type: 'wallet', chain_type: 'solana', address: WALLET }]) }, { subject: 'did:privy:u2' });
    await expect(verifyPrivyLogin(access, theirs, opts)).rejects.toMatchObject({ status: 401 });
  });

  it('refuses a user with no Solana wallet (403)', async () => {
    const noSol = idToken([{ type: 'email', address: 'a@b.co' }, { type: 'wallet', chain_type: 'ethereum', address: '0xabc' }]);
    await expect(verifyPrivyLogin(access, noSol, opts)).rejects.toMatchObject({ status: 403 });
  });
});
