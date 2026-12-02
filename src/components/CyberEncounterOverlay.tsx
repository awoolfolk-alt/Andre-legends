"use client";

import { useEffect, useState } from "react";
import {
  type CyberEncounter,
  type EncounterChoice,
} from "@/game/data/content/encounters";

function isCyberEncounter(value: unknown): value is CyberEncounter {
  if (!value || typeof value !== "object") return false;
  const encounter = value as Record<string, unknown>;
  return typeof encounter.id === "string"
    && (encounter.kind === "email" || encounter.kind === "malware" || encounter.kind === "taxonomy")
    && typeof encounter.title === "string"
    && typeof encounter.message === "string"
    && typeof encounter.prompt === "string"
    && typeof encounter.objective === "string"
    && Array.isArray(encounter.choices)
    && encounter.choices.length >= 2
    && encounter.choices.every((choice) => choice
      && typeof choice.text === "string"
      && typeof choice.correct === "boolean"
      && typeof choice.feedback === "string")
    && (encounter.sender === undefined || typeof encounter.sender === "string")
    && (encounter.subject === undefined || typeof encounter.subject === "string");
}

export default function CyberEncounterOverlay() {
  const [encounter, setEncounter] = useState<CyberEncounter | null>(null);
  const [choice, setChoice] = useState<EncounterChoice | null>(null);
  const [listenerError, setListenerError] = useState("");

  useEffect(() => {
    let disposed = false;
    let removeListener = () => {};
    import("@/game/systems/EventBus")
      .then(({ EventBus, EVT }) => {
        if (disposed) return;
        const open = (payload: unknown) => {
          if (!isCyberEncounter(payload)) {
            console.error("Ignoring malformed cyber encounter payload.", payload);
            return;
          }
          setChoice(null);
          setEncounter(payload);
        };
        EventBus.on(EVT.cyberEncounterOpen, open);
        removeListener = () => EventBus.off(EVT.cyberEncounterOpen, open);
      })
      .catch((error: unknown) => {
        console.error("Could not load the cyber encounter event bridge.", error);
        setListenerError("Random cyber practice could not start.");
      });
    return () => {
      disposed = true;
      removeListener();
    };
  }, []);

  function continueWalking() {
    if (!encounter || !choice) return;
    import("@/game/systems/EventBus")
      .then(({ EventBus, EVT }) => {
        EventBus.emit(EVT.cyberEncounterComplete);
        setEncounter(null);
        setChoice(null);
      })
      .catch((error: unknown) => {
        console.error("Could not resume the world after the cyber encounter.", error);
        setListenerError("The encounter was completed, but the world could not resume. Refresh the game to continue.");
      });
  }

  if (listenerError) {
    return <p role="alert" className="fixed bottom-4 left-1/2 z-[160] -translate-x-1/2 rounded border border-amber-300 bg-black px-4 py-3 text-sm text-amber-100">{listenerError}</p>;
  }
  if (!encounter) return null;

  return (
    <div className="fixed inset-0 z-[160] flex items-center justify-center overflow-y-auto bg-black/85 p-3 sm:p-6" role="presentation">
      <section role="dialog" aria-modal="true" aria-labelledby="cyber-encounter-title" aria-describedby="cyber-encounter-message" className="my-auto max-h-[95dvh] w-full max-w-2xl overflow-y-auto rounded-lg border-2 border-[#bcae78] bg-[#111a17] p-4 text-[#edf0e3] shadow-2xl sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] tracking-[0.2em] text-[#c6d9a5]">RANDOM CYBER AWARENESS ENCOUNTER · WORLD PAUSED</p>
            <h2 id="cyber-encounter-title" className="mt-2 text-xl font-bold text-[#f2e5b9]">{encounter.title}</h2>
          </div>
          <span className="rounded border border-[#526a59] px-2 py-1 font-mono text-[10px]">{encounter.kind === "email" ? "EMAIL REVIEW" : encounter.kind === "malware" ? "MALWARE RESPONSE" : "THREAT TAXONOMY"}</span>
        </div>
        {encounter.kind === "email" && (
          <div className="mt-4 rounded border border-[#526a59] bg-[#e8ecdf] p-4 text-[#17211b]">
            <p className="text-xs"><strong>From:</strong> {encounter.sender}</p>
            <p className="mt-1 text-xs"><strong>Subject:</strong> {encounter.subject}</p>
            <p id="cyber-encounter-message" className="mt-3 whitespace-pre-wrap text-sm leading-6">{encounter.message}</p>
          </div>
        )}
        {encounter.kind !== "email" && <p id="cyber-encounter-message" className="mt-4 rounded border border-[#526a59] bg-[#19251f] p-4 text-sm leading-6">{encounter.message}</p>}
        <p className="mt-4 text-xs text-[#b8c5b5]">{encounter.objective}</p>
        <fieldset className="mt-4 space-y-2">
          <legend className="mb-2 text-sm font-semibold">{encounter.prompt}</legend>
          {encounter.choices.map((item) => <button key={item.text} type="button" onClick={() => setChoice(item)} aria-pressed={choice?.text === item.text} className={`block min-h-12 w-full rounded border px-3 py-2 text-left text-sm ${choice?.text === item.text ? "border-[#c6d9a5] bg-[#344c3b]" : "border-[#405148] bg-[#17211b] hover:bg-[#24332a]"}`}>{item.text}</button>)}
        </fieldset>
        {choice && (
          <div className="mt-4 rounded border border-[#665d3e] bg-[#28271e] p-4" aria-live="polite">
            <p className="font-mono text-xs font-bold">{choice.correct ? "GOOD CATCH" : "REVIEW THE SAFER RESPONSE"}</p>
            <p className="mt-2 text-sm leading-6">{choice.feedback}</p>
            {!choice.correct && <p className="mt-2 text-xs text-[#e7d8ac]">Best response: {encounter.choices.find((item) => item.correct)?.text}</p>}
          </div>
        )}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[#aeb7a7]">Zombies and bosses are paused. No real messages, devices, or networks are accessed.</p>
          <button type="button" onClick={continueWalking} disabled={!choice} className="min-h-11 rounded border border-[#c6d9a5] bg-[#344c3b] px-4 font-mono text-xs disabled:cursor-not-allowed disabled:opacity-40">Continue walking</button>
        </div>
      </section>
    </div>
  );
}
