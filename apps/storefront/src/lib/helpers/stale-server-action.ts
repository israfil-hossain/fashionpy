// A redeploy changes every server-action id (they are hashed from the
// action's build). A tab left open across a deploy keeps calling the old
// ids, and Next rejects them with 409 `UnrecognizedActionError` before the
// action ever runs — login, Google sign-in, cart, everything. The only
// recovery is a full reload, which fetches the current build's chunks.
// Callers use this in their catch blocks so a stale tab heals itself on
// the first failed submit instead of failing every retry.

const RELOAD_GUARD_KEY = 'fashionpy:stale-action-reload-at';
const RELOAD_GUARD_WINDOW_MS = 60_000;

export const isStaleServerActionError = (error: unknown): boolean => {
  if (!error) {
    return false;
  }

  const name = error instanceof Error ? error.name : '';
  const message =
    error instanceof Error ? error.message : String(error);

  return (
    name === 'UnrecognizedActionError' ||
    message.includes('UnrecognizedActionError') ||
    message.includes('was not found on the server') ||
    message.includes('failed-to-find-server-action')
  );
};

// Returns true when a reload was triggered (caller should stop silently).
// The guard prevents a reload loop when the ids are wrong for another
// reason (e.g. mixed builds behind a load balancer): at most one reload
// per minute, after which the caller surfaces its normal error instead.
export const reloadForStaleServerAction = (error: unknown): boolean => {
  if (!isStaleServerActionError(error) || typeof window === 'undefined') {
    return false;
  }

  try {
    const lastReloadAt = Number(
      window.sessionStorage.getItem(RELOAD_GUARD_KEY) ?? 0
    );
    if (Date.now() - lastReloadAt < RELOAD_GUARD_WINDOW_MS) {
      return false;
    }
    window.sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
  } catch {
    // sessionStorage unavailable (private mode): fall through and reload.
  }

  window.location.reload();
  return true;
};
