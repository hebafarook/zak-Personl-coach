import AsyncStorage from '@react-native-async-storage/async-storage';

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000';
let token: string | null = null;

export async function loadToken() { token = await AsyncStorage.getItem('zak.token'); return token; }
export async function setToken(t: string | null) {
  token = t;
  if (t) await AsyncStorage.setItem('zak.token', t); else await AsyncStorage.removeItem('zak.token');
}

export class ApiError extends Error { constructor(public status: number, public code: string, public details?: unknown) { super(code); } }

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: opts.method ?? (opts.body ? 'POST' : 'GET'),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? 'request_failed', data.details);
  return data as T;
}

export const newKey = () => `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
