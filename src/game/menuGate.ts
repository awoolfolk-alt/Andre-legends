// ─────────────────────────────────────────────────────────────
// MENU GATE: every visitor starts at the main menu.
// The menu ("/") writes this note to sessionStorage when it opens.
// The game page ("/game") reads it; no note means the visitor opened
// the game link directly, so we send them to the menu first.
// sessionStorage lasts for one browser tab, so refreshing the game
// keeps you in the game, but a new visit always begins at the menu.
// ─────────────────────────────────────────────────────────────
export const MENU_SEEN_KEY = "andre-legend:menu-seen";

export function sawMenu(): boolean {
  try {
    return sessionStorage.getItem(MENU_SEEN_KEY) === "1";
  } catch {
    return true; // storage blocked: don't trap the player, let them play
  }
}
