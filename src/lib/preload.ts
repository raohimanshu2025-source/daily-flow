// After the home screen has loaded, the main tabs are fetched quietly in the background,
// so moving between tabs does not show a blank loading screen (UI review #5, 19 Dec).
let done = false;
export function preloadMainTabs() {
  if (done || typeof window === "undefined") return;
  done = true;
  const run = () => {
    [
      () => import("../pages/Income"),
      () => import("../pages/Services"),
      () => import("../pages/Savings"),
      () => import("../pages/Analytics"),
      () => import("../pages/Expenses"),
      () => import("../pages/Loans"),
    ].forEach((load) => { load().catch(() => { /* offline: the tab loads when opened */ }); });
  };
  const idle = (window as unknown as { requestIdleCallback?: (cb: () => void) => void }).requestIdleCallback;
  if (idle) idle(run); else setTimeout(run, 1500);
}
