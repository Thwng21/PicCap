import { afterEach, describe, expect, it, vi } from 'vitest';
import { OAuthService } from './oauth.service.js';

describe('OAuthService.isAppRedirect', () => {
  it('accepts the app: Expo Go, the app scheme, a local web build', () => {
    expect(OAuthService.isAppRedirect('exp://192.168.1.10:8081/--/oauth')).toBe(
      true,
    );
    expect(OAuthService.isAppRedirect('piccap://oauth')).toBe(true);
    expect(OAuthService.isAppRedirect('http://localhost:8081/oauth')).toBe(
      true,
    );
  });

  it('refuses anywhere else, so a sign-in code is never handed to a website', () => {
    expect(OAuthService.isAppRedirect('https://evil.example/oauth')).toBe(
      false,
    );
    expect(OAuthService.isAppRedirect('http://localhost.evil.example/')).toBe(
      false,
    );
    expect(OAuthService.isAppRedirect('javascript:alert(1)')).toBe(false);
    expect(OAuthService.isAppRedirect('not a url')).toBe(false);
  });

  describe('with WEB_URL set', () => {
    afterEach(() => vi.unstubAllEnvs());

    it('accepts the deployed web app, and only its exact origin', () => {
      vi.stubEnv('WEB_URL', 'https://piccap.vercel.app');
      expect(
        OAuthService.isAppRedirect('https://piccap.vercel.app/oauth'),
      ).toBe(true);
      expect(
        OAuthService.isAppRedirect(
          'https://piccap.vercel.app.evil.example/oauth',
        ),
      ).toBe(false);
      expect(OAuthService.isAppRedirect('http://piccap.vercel.app/oauth')).toBe(
        false,
      );
    });
  });
});
