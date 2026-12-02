import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearPositionCheckpoint,
  loadPositionCheckpoint,
  peekPositionRecoveryChoice,
  setActiveSlot,
  setPositionRecoveryChoice,
  takePositionRecoveryChoice,
  writePositionCheckpoint,
} from "./save";
import type { PositionCheckpoint } from "./save";

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  };
}

describe("position recovery storage", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", memoryStorage());
    vi.stubGlobal("sessionStorage", memoryStorage());
    setActiveSlot(1);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("keeps the latest checkpoint isolated to its save slot", () => {
    const boss: NonNullable<PositionCheckpoint["boss"]> = {
      id: "nike",
      hp: 550,
      x: 3100,
      y: 620,
      arenaStyle: "forest",
      bounds: { left: 2630, right: 3750, top: 300, bottom: 940 },
    };
    writePositionCheckpoint({
      scene: "Forest",
      x: 1234,
      y: 567,
      allies: ["wizard", "thief"],
      boss,
    });
    expect(loadPositionCheckpoint()).toMatchObject({
      scene: "Forest",
      x: 1234,
      y: 567,
      allies: ["wizard", "thief"],
      boss,
    });

    setActiveSlot(2);
    expect(loadPositionCheckpoint()).toBeNull();
    writePositionCheckpoint({ scene: "Kingdom", x: 800, y: 450 });
    expect(loadPositionCheckpoint()).toMatchObject({ scene: "Kingdom", x: 800, y: 450 });

    setActiveSlot(1);
    clearPositionCheckpoint();
    expect(loadPositionCheckpoint()).toBeNull();
  });

  it("consumes a recovery choice once", () => {
    setPositionRecoveryChoice("safe-zone");
    expect(peekPositionRecoveryChoice()).toBe("safe-zone");
    expect(takePositionRecoveryChoice()).toBe("safe-zone");
    expect(peekPositionRecoveryChoice()).toBeNull();
  });

  it("ignores malformed position records", () => {
    localStorage.setItem("andre-legend-position-v1-slot-1", JSON.stringify({
      scene: "Unknown",
      x: 100,
      y: 100,
      savedAt: Date.now(),
    }));
    expect(loadPositionCheckpoint()).toBeNull();
  });
});
