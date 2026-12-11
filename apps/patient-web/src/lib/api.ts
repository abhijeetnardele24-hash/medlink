import axios from 'axios';
import { auth } from './firebase';

function resolveApiOrigin(): string {
  const configured = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
  if (configured === 'same-origin' || configured === '/') {
    return typeof window !== 'undefined' ? window.location.origin : '';
  }
  if (configured) {
    return configured;
  }
  if (import.meta.env.DEV) {
    return 'http://localhost:3005';
  }
  console.warn('[MedLink] VITE_API_URL is not set in production; falling back to same-origin.');
  return typeof window !== 'undefined' ? window.location.origin : '';
}

export const API_ORIGIN = resolveApiOrigin();

export const api = axios.create({
  baseURL: `${API_ORIGIN}/v1`, // Point to the Express backend v1 API
  timeout: 10000,
});

api.interceptors.request.use(async (config) => {
  if (auth.currentUser) {
    const token = await auth.currentUser.getIdToken();
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

