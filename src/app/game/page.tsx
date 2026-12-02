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
import StudyStationBridge from "@/components/StudyStationBridge";
import CyberEncounterOverlay from "@/components/CyberEncounterOverlay";
import {
  clearPositionCheckpoint,
  clearPositionRecoveryChoice,
  loadPositionCheckpoint,
  loadSave,
  setPositionRecoveryChoice,
  takePendingMode,
  type PositionCheckpoint,
  type PositionRecoveryChoice,
} from "@/game/save";
import { isInsideSafeZone } from "@/game/systems/SafeZones";
import type { CompanionId } from "@/game/data/companions";
// Starts the cloud mirror so in-game saves also sync when the player is
// logged in — even if they opened /game directly without visiting the menu.
import { initCloudSync } from "@/game/cloud";

const ALLY_LABELS: Record<CompanionId, string> = {
  wizard: "Wizard",
  shield: "Shield Hero",
  gunslinger: "Gunslinger",
  thief: "Thief",
};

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
  const [studyTerminalOpen, setStudyTerminalOpen] = useState(false);
  const [recoveryReady, setRecoveryReady] = useState(false);
  const [recoveryPosition, setRecoveryPosition] = useState<PositionCheckpoint | null>(null);
  useEffect(() => {
    if (sawMenu()) setAllowed(true);
    else router.replace("/");
  }, [router]);
  useEffect(() => {
    if (!allowed) return;

    clearPositionRecoveryChoice();
    if (takePendingMode() === "new") {
      clearPositionCheckpoint();
      setRecoveryReady(true);
      return;
    }

    const saved = loadSave();
    let position = loadPositionCheckpoint();
    if (position) {
      position = { ...position, allies: position.allies ?? saved?.recruited ?? [] };
    }
    if (!position && saved?.pos) {
      const { scene, x, y } = saved.pos;
      if (scene === "Forest" || scene === "Kingdom") {
        position = { scene, x, y, savedAt: saved.savedAt, allies: saved.recruited ?? [] };
      }
    }
    if (position && (position.scene === "Kingdom" || !isInsideSafeZone(position.x, position.y))) {
      setRecoveryPosition(position);
    }
    setRecoveryReady(true);
  }, [allowed]);

  const chooseRecovery = (choice: PositionRecoveryChoice) => {
    setPositionRecoveryChoice(choice);
    if (choice === "safe-zone") clearPositionCheckpoint();
    setRecoveryPosition(null);
  };

  if (!allowed || !recoveryReady) return <main className="fixed inset-0 bg-[#060b16]" />;

  if (recoveryPosition) {
    return (
      <main className="fixed inset-0 flex items-center justify-center bg-[#060b16] px-5 text-[#f3e3b5]">
        <section
          aria-labelledby="recovery-title"
          aria-modal="true"
          className="w-full max-w-lg rounded-xl border border-[#d4a72c]/70 bg-[#0d1830] p-7 shadow-2xl"
          role="dialog"
        >
          <p className="text-xs uppercase tracking-[0.3em] text-[#8a94b8]">Adventure recovery</p>
          <h1 className="mt-3 font-display text-2xl text-[#ffd75e]" id="recovery-title">
            Pick up where you left off?
          </h1>
          <p className="mt-3 text-sm text-[#c8d2ff]">
            Your latest position was saved in {recoveryPosition.scene} at
            {" "}({Math.round(recoveryPosition.x)}, {Math.round(recoveryPosition.y)}).
          </p>
          <p className="mt-1 text-xs text-[#8a94b8]">
            Checkpoint saved {new Date(recoveryPosition.savedAt).toLocaleString()}.
          </p>
          <p className="mt-3 text-sm text-[#c8d2ff]">
            Party saved: {recoveryPosition.allies?.length
              ? recoveryPosition.allies.map((ally) => ALLY_LABELS[ally]).join(", ")
              : "no allies recruited"}
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <button
              className="flex-1 rounded-md border border-[#d4a72c] bg-[#d4a72c]/15 px-4 py-3 font-semibold text-[#ffd75e] hover:bg-[#d4a72c]/25"
              onClick={() => chooseRecovery("resume")}
              type="button"
            >
              Resume at last position
            </button>
            <button
              className="flex-1 rounded-md border border-[#8a94b8]/60 px-4 py-3 text-[#c8d2ff] hover:bg-white/5"
              onClick={() => chooseRecovery("safe-zone")}
              type="button"
            >
              Restart at safe zone
            </button>
          </div>
        </section>
      </main>
    );
  }

  return (
    // relative = lets the buttons below position themselves inside this box.
    // h-screen w-screen = fill the whole window. bg-[#060b16] = deep night-blue.
    <main className={`fixed inset-0 h-dvh w-screen select-none overflow-hidden bg-[#060b16] ${studyTerminalOpen ? "z-[60]" : ""}`}>
      {/* The game canvas fills the page. */}
      <PhaserGame />
      <PortfolioOverlay />
      <GameOverlay />
      <StudyStationBridge onVisibilityChange={setStudyTerminalOpen} />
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
