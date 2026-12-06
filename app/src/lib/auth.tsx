import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';

import { api, ApiError, setAuthToken, setUnauthorizedHandler } from './api';
import { prefs } from './prefs';
import { tokenStorage } from './token-storage';
import type { AuthResult, Me, OAuthProvider, SecondStep } from './types';

// On web, the sign-in popup lands back here and hands its URL to the opener.
WebBrowser.maybeCompleteAuthSession();

interface AuthState {
  /** False until the saved token has been checked. */
  ready: boolean;
  user: Me | null;
  /**
   * Resolves with a second-step token when the account has two-step verification:
   * the code screen finishes the sign-in with `completeSecondStep`.
   */
  signIn: (identifier: string, password: string) => Promise<string | null>;
  completeSecondStep: (mfaToken: string, code: string) => Promise<void>;
  /** A fresh token for this device (after changing the password, signing others out). */
  adoptToken: (token: string) => Promise<void>;
  /** Signing up, step 1: mails a code to the email. */
  signUp: (input: {
    email: string;
    username: string;
    displayName: string;
    password: string;
  }) => Promise<void>;
  /** Signing up, step 2: the code from the email makes the account and signs in. */
  verifySignUp: (email: string, code: string) => Promise<void>;
  /**
   * Google / Facebook in a system browser sheet. Resolves false when the user closed
   * it; throws with a message to show when it failed.
   */
  /** False when closed; a second-step token when a code is still needed. */
  signInWith: (provider: OAuthProvider) => Promise<boolean | string>;
  /**
   * Web only: finishes a Google / Facebook sign-in when the provider sends the page back
   * to /oauth with a `code`. Same results as `signInWith`.
   */
  completeWebSignIn: (code: string) => Promise<boolean | string>;
  signOut: () => Promise<void>;
  setUser: (user: Me) => void;
}

const AuthContext = createContext<AuthState | null>(null);

/** The signed-in profile, kept with the token so the app opens straight in. */
const PROFILE_KEY = 'me';
const saveProfile = (user: Me) => prefs.set(PROFILE_KEY, JSON.stringify(user)).catch(() => {});
async function loadProfile(): Promise<Me | null> {
  try {
    const raw = await prefs.get(PROFILE_KEY);
    return raw ? (JSON.parse(raw) as Me) : null;
  } catch {
    return null;
  }
}
const needsCode = (r: AuthResult | SecondStep): r is SecondStep =>
  'mfaRequired' in r && r.mfaRequired;
const isOffline = (e: unknown) => e instanceof ApiError && e.status === 0;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUserState] = useState<Me | null>(null);

  /** Every profile change is also kept on the device for the next start. */
  const setUser = useCallback((next: Me) => {
    setUserState(next);
    void saveProfile(next);
  }, []);

  const signOut = useCallback(async () => {
    setAuthToken(null);
    setUserState(null);
    await Promise.all([tokenStorage.clear(), prefs.set(PROFILE_KEY, '').catch(() => {})]);
  }, []);

  useEffect(() => {
    // Only the server saying the token is no good (401) signs the device out.
    setUnauthorizedHandler(() => void signOut());
    let cancelled = false;

    /** Checks the saved session with the server and swaps in a fresh token. */
    async function revalidate() {
      for (let attempt = 0; !cancelled; attempt++) {
        try {
          const me = await api.me();
          if (cancelled) return;
          setUser(me);
          const fresh = await api.renewToken();
          setAuthToken(fresh.accessToken);
          await tokenStorage.set(fresh.accessToken);
          return;
        } catch (error) {
          // Server not up yet or no network: stay signed in and try again shortly.
          if (!isOffline(error)) return;
          await sleep(Math.min(30_000, 2_000 * 2 ** attempt));
        }
      }
    }

    (async () => {
      const [token, cached] = await Promise.all([tokenStorage.get(), loadProfile()]);
      if (!token) {
        setReady(true);
        return;
      }
      setAuthToken(token);
      if (cached) {
        // Straight in, with the profile from last time; the server confirms meanwhile.
        setUserState(cached);
        setReady(true);
        void revalidate();
        return;
      }
      // Signed in before profiles were kept on the device: wait for the server once.
      try {
        setUser(await api.me());
        void api
          .renewToken()
          .then((fresh) => {
            setAuthToken(fresh.accessToken);
            return tokenStorage.set(fresh.accessToken);
          })
          .catch(() => {});
      } catch (error) {
        // Offline: keep the token and keep trying; the app opens as soon as it answers.
        if (isOffline(error)) void revalidate();
        else await signOut();
      } finally {
        setReady(true);
      }
    })();
    return () => {
      cancelled = true;
      setUnauthorizedHandler(null);
    };
  }, [signOut, setUser]);

  const accept = useCallback(
    async (result: AuthResult) => {
      setAuthToken(result.accessToken);
      await tokenStorage.set(result.accessToken);
      setUser(result.user);
    },
    [setUser],
  );

  const value = useMemo<AuthState>(
    () => ({
      ready,
      user,
      signIn: async (identifier, password) => {
        const r = await api.login(identifier, password);
        if (needsCode(r)) return r.mfaToken;
        await accept(r);
        return null;
      },
      completeSecondStep: async (mfaToken, code) =>
        accept(await api.loginSecondStep(mfaToken, code)),
      adoptToken: async (token) => {
        setAuthToken(token);
        await tokenStorage.set(token);
      },
      signUp: async (input) => {
        await api.register(input);
      },
      verifySignUp: async (email, code) => accept(await api.verifyRegister(email, code)),
      signInWith: async (provider) => {
        const starts = await api.oauthProviders();
        const start = starts[provider];
        if (!start)
          throw new Error(
            `Đăng nhập bằng ${provider === 'google' ? 'Google' : 'Facebook'} chưa được bật trên máy chủ`,
          );
        // On web the whole page goes to the provider and comes back to /oauth. A popup
        // would open only after the request above, too long after the tap for phone
        // browsers, which then block it.
        if (Platform.OS === 'web') {
          const verifier = base64url(Crypto.getRandomBytes(32));
          const challenge = await challengeFor(verifier);
          sessionStorage.setItem(WEB_VERIFIER_KEY, verifier);
          const back = `${window.location.origin}/oauth`;
          window.location.assign(
            `${start}?redirect=${encodeURIComponent(back)}&challenge=${challenge}`,
          );
          // The page is leaving: stay "busy" until it does.
          return new Promise<never>(() => {});
        }
        // Where the server sends the browser back: exp://<this computer>/--/oauth in Expo Go.
        const back = Linking.createURL('oauth');
        // A secret only this app holds: the server gets its hash now and the secret
        // itself with the code, so a code that ends up anywhere else can't be used.
        const verifier = base64url(Crypto.getRandomBytes(32));
        const challenge = await challengeFor(verifier);
        const result = await WebBrowser.openAuthSessionAsync(
          `${start}?redirect=${encodeURIComponent(back)}&challenge=${challenge}`,
          back,
        );
        if (result.type !== 'success') return false;
        const params = new URL(result.url).searchParams;
        const error = params.get('error');
        if (error === 'cancelled') return false;
        if (error) throw new Error(error);
        const code = params.get('code');
        if (!code) throw new Error('Đăng nhập không thành công, hãy thử lại');
        const r = await api.oauthExchange(code, verifier);
        if (needsCode(r)) return r.mfaToken;
        await accept(r);
        return true;
      },
      completeWebSignIn: async (code) => {
        const verifier = sessionStorage.getItem(WEB_VERIFIER_KEY);
        sessionStorage.removeItem(WEB_VERIFIER_KEY);
        if (!verifier) throw new Error('Phiên đăng nhập đã hết hạn, hãy thử lại');
        const r = await api.oauthExchange(code, verifier);
        if (needsCode(r)) return r.mfaToken;
        await accept(r);
        return true;
      },
      signOut,
      setUser,
    }),
    [ready, user, accept, signOut, setUser],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}

/** Web: the secret for a sign-in in progress, kept while the page visits the provider. */
const WEB_VERIFIER_KEY = 'piccap.oauthVerifier';

/** SHA-256 of the secret, as base64url: what the server is given up front. */
async function challengeFor(verifier: string) {
  return base64url(
    new Uint8Array(
      await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, new TextEncoder().encode(verifier)),
    ),
  );
}

/** Bytes as base64url (no padding), as OAuth's PKCE uses. */
function base64url(bytes: Uint8Array) {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function useAuth() {
  const ctx = use(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

/** For screens inside the signed-in group, where the user is always set. */
export function useMe(): Me {
  const { user } = useAuth();
  if (!user) throw new Error('useMe used while signed out');
  return user;
}
