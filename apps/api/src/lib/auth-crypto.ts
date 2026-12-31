import { createHash, randomBytes } from 'node:crypto';

export function createOpaqueToken(byteLength = 32): string {
  return randomBytes(byteLength).toString('base64url');
}

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

export function createPkceChallenge(codeVerifier: string): string {
  return createHash('sha256').update(codeVerifier, 'ascii').digest('base64url');
}

export interface AuthSecrets {
  state: string;
  nonce: string;
  codeVerifier: string;
  codeChallenge: string;
}

export function generateAuthSecrets(): AuthSecrets {
  const codeVerifier = createOpaqueToken(48);

  return {
    state: createOpaqueToken(32),
    nonce: createOpaqueToken(32),
    codeVerifier,
    codeChallenge: createPkceChallenge(codeVerifier),
  };
}
