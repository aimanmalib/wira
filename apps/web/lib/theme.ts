/** The visitor's choice of colours. Without one the page follows the device (app/tokens.css). */
const KEY = "theme";
const DARK_DEVICE = "(prefers-color-scheme: dark)";

/** Runs in the head of the page. Storage can be switched off, and then the device decides. */
export const APPLY_CHOICE = `try{const t=localStorage.getItem("${KEY}");if(t==="dark"||t==="light")document.documentElement.dataset.theme=t}catch{}`;

const changed = new Set<() => void>();

export function watchTheme(notify: () => void): () => void {
  const device = window.matchMedia(DARK_DEVICE);
  device.addEventListener("change", notify);
  changed.add(notify);
  return () => {
    device.removeEventListener("change", notify);
    changed.delete(notify);
  };
}

export function isDark(): boolean {
  const { theme } = document.documentElement.dataset;
  return theme ? theme === "dark" : window.matchMedia(DARK_DEVICE).matches;
}

/** Switches the colours. A choice that equals the device's own is dropped, so the page follows the device again. */
export function switchTheme(): void {
  const dark = !isDark();
  const { dataset } = document.documentElement;
  const choice = dark === window.matchMedia(DARK_DEVICE).matches ? null : dark ? "dark" : "light";
  if (choice) dataset.theme = choice;
  else delete dataset.theme;
  try {
    if (choice) localStorage.setItem(KEY, choice);
    else localStorage.removeItem(KEY);
  } catch {
    // Without storage the choice lasts until the page is left.
  }
  for (const notify of changed) notify();
}
