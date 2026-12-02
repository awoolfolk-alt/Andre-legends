// ─────────────────────────────────────────────────────────────
// GAME PAGE ("/game")
// Because this file is in app/game/, Next.js serves it at the URL "/game".
// The menu's "New Adventure" button sends the player here.
// ─────────────────────────────────────────────────────────────

// "use client" = run in the browser, because the game needs a real screen.
"use client";

// Link = Next.js's version of an <a> tag. It changes pages without a full reload.
import Link from "next/link";
import { PORTFOLIO_PROFILE } from "@/game/data/portfolioChapters";
// useEffect runs once after the page appears — perfect for one-time setup.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { sawMenu } from "@/game/menuGate";
// The React-to-Phaser bridge that actually starts the game.
import PhaserGame from "@/components/PhaserGame";
// "P" opens the portfolio panel over the game (projects, resume links).
import PortfolioOverlay from "@/components/PortfolioOverlay";
// The floating sound on/off button (pause lives in the game's own ESC menu).
import GameOverlay from "@/components/GameOverlay";
import BossArenaBridge from "@/components/BossArenaBridge";
import StudyStationBridge from "@/components/StudyStationBridge";
import CyberEncounterOverlay from "@/components/CyberEncounterOverlay";
// Starts the cloud mirror so in-game saves also sync when the player is
// logged in — even if they opened /game directly without visiting the menu.
import { initCloudSync } from "@/game/cloud";

export default function GamePage() {
  // Register the "every local save also goes to the cloud" hook on this
  // page too. It runs once; calling it again anywhere else is a no-op.
  useEffect(() => {
    initCloudSync();
  }, []);

  // START AT THE MENU: if the visitor skipped the main menu (opened this
  // link directly), send them there first. Nothing renders until we've
  // checked, so the game doesn't start loading and then get yanked away.
  const router = useRouter();
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    if (sawMenu()) setAllowed(true);
    else router.replace("/");
  }, [router]);
  if (!allowed) return <main className="fixed inset-0 bg-[#060b16]" />;

  return (
    // relative = lets the buttons below position themselves inside this box.
    // h-screen w-screen = fill the whole window. bg-[#060b16] = deep night-blue.
    <main className="fixed inset-0 h-dvh w-screen select-none overflow-hidden bg-[#060b16]">
      {/* The game canvas fills the page. */}
      <PhaserGame />
      <PortfolioOverlay />
      <GameOverlay />
      <BossArenaBridge />
      <StudyStationBridge />
      <CyberEncounterOverlay />
      {/* A small button floating in the top-right corner that takes the
          player back to the main menu at "/". It sits at 12vh so it lines
          up with the sound button on the left and clears the game's HUD. */}
      <Link
        href="/"
        className="absolute right-4 rounded-md border border-legacy/40 bg-navy/70 px-3 py-1 text-xs text-legacy hover:bg-navy"
        style={{ top: "12vh" }}
      >
        ◂ Menu
      </Link>
      {/* Right under Menu: a way out of the game and back to Andre's portfolio
          site, so a visitor who came from the portfolio can always get back. */}
      <a
        href={PORTFOLIO_PROFILE.site}
        className="absolute right-4 rounded-md border border-legacy/40 bg-navy/70 px-3 py-1 text-xs text-legacy hover:bg-navy"
        style={{ top: "calc(12vh + 34px)" }}
      >
        ⌂ Portfolio
      </a>
    </main>
  );
}
