const RELOAD_KEY = "baa:chunk-recovery";
const RELOAD_INTERVAL = 60000;

export const isChunkLoadError = (error) =>
  error?.name === "ChunkLoadError" ||
  /Loading (?:CSS )?chunk .+ failed|CSS_CHUNK_LOAD_FAILED|Failed to fetch dynamically imported module|Importing a module script failed/i.test(error?.message || "");

/** Recover a stale tab once. Storage failure leaves a manual refresh button. */
export const recoverChunkLoad = (error, browser = window, now = Date.now()) => {
  if (!isChunkLoadError(error)) return false;
  try {
    const previous = Number(browser.sessionStorage.getItem(RELOAD_KEY));
    if (previous && now - previous < RELOAD_INTERVAL) return false;
    browser.sessionStorage.setItem(RELOAD_KEY, String(now));
  } catch {
    return false;
  }
  browser.location.reload();
  return true;
};
