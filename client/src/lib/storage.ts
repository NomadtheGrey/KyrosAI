import type { ThemeId } from "@shared/schema";

const STORAGE_KEY = "kyrosai_local_prefs";

interface LocalPrefs {
  theme: ThemeId;
}

export function loadLocalPrefs(): LocalPrefs {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      return JSON.parse(stored);
    }
  } catch (e) {
    console.error("Failed to load local prefs:", e);
  }
  return { theme: "midnight-black" };
}

export function saveLocalPrefs(prefs: LocalPrefs): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch (e) {
    console.error("Failed to save local prefs:", e);
  }
}
