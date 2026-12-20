import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  updateProfile,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);
export const signInWithEmail = (email: string, password: string) =>
  signInWithEmailAndPassword(auth, email, password);
export const signUpWithEmail = async (email: string, password: string, displayName: string) => {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  if (displayName.trim()) {
    await updateProfile(cred.user, { displayName: displayName.trim() });
  }
  return cred;
};
export const resetPassword = (email: string) => sendPasswordResetEmail(auth, email);
export const logOut = () => signOut(auth);

declare const __STARKCORE_API_URL_ERROR__: string | undefined;

function resolveApiBaseUrl(): { baseUrl: string; error: string | null } {
  const buildError =
    typeof __STARKCORE_API_URL_ERROR__ === 'string' ? __STARKCORE_API_URL_ERROR__ : '';
  if (buildError === 'postgres') {
    return {
      baseUrl: '',
      error:
        'VITE_API_BASE_URL must be an HTTP/HTTPS backend API URL, not a PostgreSQL connection string. Remove the database URL from frontend secrets and rotate the exposed credentials.',
    };
  }
  if (buildError === 'invalid') {
    return {
      baseUrl: '',
      error: 'VITE_API_BASE_URL must be a valid HTTP/HTTPS backend API URL.',
    };
  }

  const raw = (import.meta.env.VITE_API_BASE_URL ?? '').trim();
  if (!raw) {
    return { baseUrl: '', error: null };
  }

  if (/^postgres(ql)?:\/\//i.test(raw)) {
    return {
      baseUrl: '',
      error:
        'VITE_API_BASE_URL must be an HTTP/HTTPS backend API URL, not a PostgreSQL connection string. Move DATABASE_URL to your backend (Render) environment variables only.',
    };
  }

  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        baseUrl: '',
        error: 'VITE_API_BASE_URL must start with http:// or https://.',
      };
    }
    return { baseUrl: parsed.origin + parsed.pathname.replace(/\/+$/, ''), error: null };
  } catch {
    return {
      baseUrl: '',
      error: 'VITE_API_BASE_URL is not a valid HTTP/HTTPS backend URL.',
    };
  }
}

const resolvedApi = resolveApiBaseUrl();
const API_BASE_URL = resolvedApi.baseUrl;
export const apiConfigError: string | null = resolvedApi.error;

export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${normalizedPath}` : normalizedPath;
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  if (apiConfigError) {
    throw new Error(apiConfigError);
  }
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('User must be signed in.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(apiUrl(input), { ...init, headers });
}
