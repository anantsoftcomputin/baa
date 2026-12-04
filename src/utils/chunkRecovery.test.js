import { isChunkLoadError, recoverChunkLoad } from "./chunkRecovery";

const chunkError = Object.assign(new Error("Loading chunk 628 failed."), { name: "ChunkLoadError" });
const browser = () => {
  const storage = new Map();
  return { sessionStorage: { getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, value) }, location: { reload: jest.fn() } };
};

test("a missing lazy chunk refreshes a stale tab once and prevents a reload loop", () => {
  const page = browser();
  expect(recoverChunkLoad(chunkError, page, 100000)).toBe(true);
  expect(recoverChunkLoad(chunkError, page, 100001)).toBe(false);
  expect(page.location.reload).toHaveBeenCalledTimes(1);
});

test("ordinary application errors do not trigger an automatic refresh", () => {
  const page = browser();
  expect(recoverChunkLoad(new Error("Payment failed"), page, 100000)).toBe(false);
  expect(page.location.reload).not.toHaveBeenCalled();
});

test("unavailable session storage leaves recovery to the manual button", () => {
  const page = browser();
  page.sessionStorage.setItem = () => { throw new Error("Storage blocked"); };
  expect(recoverChunkLoad(chunkError, page, 100000)).toBe(false);
  expect(page.location.reload).not.toHaveBeenCalled();
});

test.each(["Loading CSS chunk 23 failed.", "Failed to fetch dynamically imported module", "Importing a module script failed."])("recognizes module-load failures: %s", message => {
  expect(isChunkLoadError(new Error(message))).toBe(true);
});
