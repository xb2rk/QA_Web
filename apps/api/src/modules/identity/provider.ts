import type { ApiEnv } from '@aether/config';
import * as oidc from 'openid-client';

export interface IdentityClaims {
  issuer: string;
  subject: string;
  email: string;
  emailVerified: boolean;
  name?: string;
}

export interface AuthorizationUrlInput {
  redirectUri: string;
  state: string;
  nonce: string;
  codeChallenge: string;
}

export interface ExchangeCodeInput {
  code: string;
  state: string;
  nonce: string;
  codeVerifier: string;
  redirectUri: string;
  currentUrl: URL;
}

export interface IdentityProvider {
  buildAuthorizationUrl(input: AuthorizationUrlInput): Promise<string>;
  exchangeCode(input: ExchangeCodeInput): Promise<IdentityClaims>;
}

export class GoogleIdentityProvider implements IdentityProvider {
  private configurationPromise: Promise<oidc.Configuration> | null = null;

  constructor(private readonly env: ApiEnv) {}

  private getConfiguration(): Promise<oidc.Configuration> {
    if (!this.configurationPromise) {
      const clientId = this.env.GOOGLE_CLIENT_ID;
      const clientSecret = this.env.GOOGLE_CLIENT_SECRET;
      if (!clientId || !clientSecret) {
        return Promise.reject(new Error('Google OIDC client credentials are missing.'));
      }

      this.configurationPromise = oidc.discovery(
        new URL('https://accounts.google.com'),
        clientId,
        clientSecret,
      );
    }

    return this.configurationPromise;
  }

  async buildAuthorizationUrl(input: AuthorizationUrlInput): Promise<string> {
    const configuration = await this.getConfiguration();
    const url = oidc.buildAuthorizationUrl(configuration, {
      redirect_uri: input.redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state: input.state,
      nonce: input.nonce,
      code_challenge: input.codeChallenge,
      code_challenge_method: 'S256',
      prompt: 'select_account',
    });

    return url.toString();
  }

  async exchangeCode(input: ExchangeCodeInput): Promise<IdentityClaims> {
    const configuration = await this.getConfiguration();
    const tokens = await oidc.authorizationCodeGrant(configuration, input.currentUrl, {
      expectedState: input.state,
      expectedNonce: input.nonce,
      idTokenExpected: true,
      pkceCodeVerifier: input.codeVerifier,
    });
    const claims = tokens.claims();

    if (!claims) {
      throw new Error('ID token claims are missing.');
    }

    const name = typeof claims.name === 'string' ? claims.name : undefined;
    return {
      issuer: claims.iss,
      subject: claims.sub,
      email: typeof claims.email === 'string' ? claims.email : '',
      emailVerified: claims.email_verified === true,
      ...(name ? { name } : {}),
    };
  }
}
