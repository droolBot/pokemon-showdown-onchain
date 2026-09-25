const BANNED_KEYS = new Set([
  'vanitymintprivatekey',
  'mintsecret',
  'secretkey',
  'privatekey',
  'basesecret',
  'mintkeypair',
]);

/** True when a JSON body carries a mint or wallet secret field. */
export function payloadHasSecret(value: unknown): boolean {
  if (value == null || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some(payloadHasSecret);
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if (BANNED_KEYS.has(key.toLowerCase())) return true;
    if (payloadHasSecret(child)) return true;
  }
  return false;
}
