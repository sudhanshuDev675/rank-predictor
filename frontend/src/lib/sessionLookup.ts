// Share simultaneous reads within a tab. Only the signed-out result may
// survive a completed request. Never retain profiles or permissions here.
export function sessionLookup<T extends { authenticated: boolean }>(
  load: () => Promise<T>,
  eventName: string
) {
  let current: Promise<T> | undefined;
  let expires = 0;

  function read(): Promise<T> {
    if (typeof window === "undefined") return load();
    if (current && Date.now() < expires) return current;
    expires = Infinity;
    const pending = load().then(
      (status) => {
        if (current === pending) {
          if (status.authenticated) current = undefined;
          else expires = Date.now() + 60_000;
        }
        return status;
      },
      (error) => {
        if (current === pending) current = undefined;
        throw error;
      }
    );
    current = pending;
    return pending;
  }

  function reset() {
    current = undefined;
    window.dispatchEvent(new Event(eventName));
  }

  if (typeof window !== "undefined") {
    window.addEventListener("storage", (event) => {
      if (event.key === eventName) reset();
    });
  }

  function invalidate() {
    if (typeof window === "undefined") return;
    reset();
    try {
      // Other tabs only need a change signal, never a token or user data.
      window.localStorage.setItem(eventName, String(Date.now()));
    } catch {
      // Storage may be disabled. This tab has already refreshed.
    }
  }

  return { read, invalidate };
}
