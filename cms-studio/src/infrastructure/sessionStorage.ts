import type { AuthSessionPort } from '../application/ports.ts';

const STORAGE_KEY = 'emmanuel_cms_studio_jwt';

export class BrowserSessionAdapter implements AuthSessionPort {
  private memoryFallback: string | null = null;

  getToken(): string | null {
    try {
      const val = window.localStorage.getItem(STORAGE_KEY);
      return val || this.memoryFallback;
    } catch {
      return this.memoryFallback;
    }
  }

  setToken(token: string): void {
    this.memoryFallback = token;
    try {
      window.localStorage.setItem(STORAGE_KEY, token);
    } catch {
      // Fallback to in-memory token if storage is restricted
    }
  }

  clearToken(): void {
    this.memoryFallback = null;
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore restricted storage cleanup errors
    }
  }
}
