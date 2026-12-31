import { describe, expect, it } from 'vitest';
import {
  createOpaqueToken,
  createPkceChallenge,
  generateAuthSecrets,
  sha256Hex,
} from './auth-crypto.js';

describe('auth crypto', () => {
  it('creates a URL-safe opaque token with 256 bits of entropy by default', () => {
    const token = createOpaqueToken();

    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(Buffer.from(token, 'base64url')).toHaveLength(32);
    expect(createOpaqueToken()).not.toBe(token);
  });

  it('hashes tokens with SHA-256 hex', () => {
    expect(sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('creates an RFC 7636 S256 PKCE challenge', () => {
    expect(createPkceChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    );
  });

  it('generates a state, nonce, and valid PKCE verifier', () => {
    const secrets = generateAuthSecrets();

    expect(secrets.state).not.toBe(secrets.nonce);
    expect(secrets.codeVerifier.length).toBeGreaterThanOrEqual(43);
    expect(secrets.codeVerifier.length).toBeLessThanOrEqual(128);
    expect(secrets.codeChallenge).toBe(createPkceChallenge(secrets.codeVerifier));
  });
});
