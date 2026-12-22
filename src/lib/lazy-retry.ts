import React, { lazy, type ComponentType, type LazyExoticComponent } from 'react';

const RELOAD_STORAGE_KEY = 'qorbiq_chunk_reload_at';
const RELOAD_COOLDOWN_MS = 12_000;

export function isChunkLoadError(err: unknown): boolean {
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
      ? err
      : '';
  const lower = msg.toLowerCase();
  return (
    lower.includes('failed to fetch dynamically imported module') ||
    lower.includes('importing a module script failed') ||
    lower.includes('error loading dynamically imported module') ||
    lower.includes('chunkloaderror') ||
    lower.includes('loading chunk')
  );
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
      return await importer();
    } catch (err: unknown) {
      if (isChunkLoadError(err) && attemptStaleChunkReload()) {
        // Wait cleanly while browser reloads into the fresh index.html & chunks
        return await new Promise<{ default: T }>(() => {});
      }
      throw err;
    }
  });
}
