import React, { lazy, type ComponentType, type LazyExoticComponent } from 'react';

const RELOAD_STORAGE_KEY = 'qorbiq_chunk_reload_at';
const RELOAD_COOLDOWN_MS = 12_000;

export function isChunkLoadError(err: unknown): boolean {
  const s = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  return /dynamically imported|importing a module|reading 'default'|chunk/.test(s);
}

/**
 * Performs a single safe reload when an open browser tab requests a JS chunk
 * that was replaced by a newer Cloudflare Pages deployment.
 */
export function attemptStaleChunkReload(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const lastStr = window.sessionStorage.getItem(RELOAD_STORAGE_KEY);
    const lastTs = lastStr ? Number(lastStr) : 0;
    const now = Date.now();
    if (Number.isFinite(lastTs) && lastTs > 0 && now - lastTs < RELOAD_COOLDOWN_MS) {
      return false;
    }
    window.sessionStorage.setItem(RELOAD_STORAGE_KEY, String(now));
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}

export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>
): LazyExoticComponent<T> {
  return lazy(async () => {
    try {
      const mod = await importer();
      if (!mod?.default) throw new Error("reading 'default'");
      return mod;
    } catch (err: unknown) {
      if (isChunkLoadError(err) && attemptStaleChunkReload()) {
        return await new Promise<{ default: T }>(() => {});
      }
      throw err;
    }
  });
}
