import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

import { DRIVE_SCOPE, DriveError } from '@/features/google/drive';

type SignInModule = typeof import('@react-native-google-signin/google-signin');

/**
 * Google sign-in needs native code that Expo Go doesn't have, so it only works in the
 * installed app. In Expo Go the library is never loaded (loading it would crash).
 */
export const googleSignInAvailable =
  Platform.OS === 'android' && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

export interface GoogleAccount {
  email: string;
  name: string | null;
  photo: string | null;
}

let loaded: SignInModule | null = null;

async function lib(): Promise<SignInModule> {
  if (!googleSignInAvailable) {
    throw new Error('Google sign-in works in the installed NutriChat app, not in Expo Go.');
  }
  if (!loaded) {
    loaded = await import('@react-native-google-signin/google-signin');
    // Only the private NutriChat folder in Drive. No webClientId: we never need an ID token.
    loaded.GoogleSignin.configure({ scopes: [DRIVE_SCOPE] });
  }
  return loaded;
}

const toAccount = (u: { email: string; name: string | null; photo: string | null }) => ({
  email: u.email,
  name: u.name,
  photo: u.photo,
});

/** Plain-English message for a sign-in failure. */
export function signInErrorMessage(err: unknown): string {
  const code = typeof err === 'object' && err && 'code' in err ? String(err.code) : '';
  const msg = err instanceof Error ? err.message : String(err);
  if (code === 'PLAY_SERVICES_NOT_AVAILABLE') {
    return 'Google Play services is missing or out of date on this phone. Update it from the Play Store.';
  }
  if (code === 'IN_PROGRESS') return 'Sign-in is already open.';
  if (code === '10' || /DEVELOPER_ERROR/.test(msg)) {
    return 'Google sign-in is not set up for this app yet (the app is not registered with Google).';
  }
  if (code === '7' || /NETWORK_ERROR/.test(msg)) return 'No internet connection. Try again.';
  return `Could not sign in to Google. ${msg}`;
}

/** Opens Google's account picker. Null if the user backed out. */
export async function signInWithGoogle(): Promise<GoogleAccount | null> {
  const { GoogleSignin, isSuccessResponse } = await lib();
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const res = await GoogleSignin.signIn();
  if (!isSuccessResponse(res)) return null;
  if (!res.data.scopes.includes(DRIVE_SCOPE)) {
    const added = await GoogleSignin.addScopes({ scopes: [DRIVE_SCOPE] });
    if (!added || !isSuccessResponse(added)) {
      await GoogleSignin.signOut();
      throw new Error('NutriChat needs permission to use its private folder in your Google Drive.');
    }
  }
  return toAccount(res.data.user);
}

/** The account from last time, without showing anything. Null if not signed in. */
export async function restoreGoogleSession(): Promise<GoogleAccount | null> {
  if (!googleSignInAvailable) return null;
  const { GoogleSignin } = await lib();
  if (!GoogleSignin.hasPreviousSignIn()) return null;
  const res = await GoogleSignin.signInSilently();
  return res.type === 'success' ? toAccount(res.data.user) : null;
}

export async function signOutOfGoogle(): Promise<void> {
  const { GoogleSignin } = await lib();
  await GoogleSignin.signOut();
}

/**
 * Runs a Drive call with a fresh access token. Tokens last about an hour; if Drive says
 * the token expired, it is refreshed once and the call retried.
 */
export async function withDriveToken<T>(call: (token: string) => Promise<T>): Promise<T> {
  const { GoogleSignin } = await lib();
  const { accessToken } = await GoogleSignin.getTokens();
  try {
    return await call(accessToken);
  } catch (err) {
    if (!(err instanceof DriveError) || err.status !== 401) throw err;
    await GoogleSignin.clearCachedAccessToken(accessToken);
    const fresh = await GoogleSignin.getTokens();
    return call(fresh.accessToken);
  }
}
