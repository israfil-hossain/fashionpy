import { afterEach, describe, expect, test, vi } from 'vitest';

import {
  isStaleServerActionError,
  reloadForStaleServerAction
} from '../stale-server-action';

const staleError = () =>
  new Error(
    'Server Action "0035401bf5ca9feab9bc93781d908f59aa1f70f488" was not found on the server.'
  );

describe('isStaleServerActionError', () => {
  test('matches the UnrecognizedActionError thrown after a redeploy', () => {
    const error = staleError();
    error.name = 'UnrecognizedActionError';
    expect(isStaleServerActionError(error)).toBe(true);
  });

  test('matches by message when the name is lost', () => {
    expect(isStaleServerActionError(staleError())).toBe(true);
    expect(
      isStaleServerActionError(
        'UnrecognizedActionError: Server Action "abc" was not found'
      )
    ).toBe(true);
  });

  test('does not match ordinary auth or network errors', () => {
    expect(isStaleServerActionError(new Error('Invalid credentials'))).toBe(
      false
    );
    expect(isStaleServerActionError(new Error('Network request failed'))).toBe(
      false
    );
    expect(isStaleServerActionError(null)).toBe(false);
    expect(isStaleServerActionError(undefined)).toBe(false);
  });
});

describe('reloadForStaleServerAction', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  test('reloads once for a stale action and reports it', () => {
    const reload = vi.fn();
    const store = new Map<string, string>();
    vi.stubGlobal('window', {
      location: { reload },
      sessionStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => store.set(key, value)
      }
    });

    expect(reloadForStaleServerAction(staleError())).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  test('does not reload again inside the guard window', () => {
    const reload = vi.fn();
    const store = new Map<string, string>([
      ['fashionpy:stale-action-reload-at', String(Date.now())]
    ]);
    vi.stubGlobal('window', {
      location: { reload },
      sessionStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => store.set(key, value)
      }
    });

    expect(reloadForStaleServerAction(staleError())).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  test('ignores non-stale errors', () => {
    const reload = vi.fn();
    vi.stubGlobal('window', {
      location: { reload },
      sessionStorage: { getItem: () => null, setItem: vi.fn() }
    });

    expect(reloadForStaleServerAction(new Error('Invalid credentials'))).toBe(
      false
    );
    expect(reload).not.toHaveBeenCalled();
  });
});
