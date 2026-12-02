import { describe, expect, it } from "vitest";
import {
  advanceEncounterSchedule,
  completeEncounterSchedule,
  createEncounterSchedule,
  ENCOUNTER_COOLDOWN_MS,
  isEncounterReady,
  isEncounterSchedule,
  pickCyberEncounter,
  randomDistanceTarget,
} from "./encounters";

describe("random cyber awareness encounters", () => {
  it("requires both elapsed wall-clock time and real walking distance", () => {
    const schedule = createEncounterSchedule(10_000, () => 0);
    const walked = advanceEncounterSchedule(schedule, schedule.distanceTarget);
    expect(isEncounterReady(walked, 10_000 + ENCOUNTER_COOLDOWN_MS - 1)).toBe(false);
    expect(isEncounterReady(walked, 10_000 + ENCOUNTER_COOLDOWN_MS)).toBe(true);

    const timePassed = advanceEncounterSchedule(schedule, schedule.distanceTarget - 1);
    expect(isEncounterReady(timePassed, 10_000 + ENCOUNTER_COOLDOWN_MS * 2)).toBe(false);
  });

  it("ignores negative distance, chooses a randomized walking threshold, and validates persistence data", () => {
    expect(advanceEncounterSchedule(createEncounterSchedule(100, () => 0.5), -20).distanceSinceEncounter).toBe(0);
    expect(randomDistanceTarget(() => 0)).toBe(520);
    expect(randomDistanceTarget(() => 0.99)).toBeLessThanOrEqual(900);
    expect(isEncounterSchedule(createEncounterSchedule(100, () => 0))).toBe(true);
    expect(isEncounterSchedule({ lastEncounterAt: "later", distanceSinceEncounter: 0, distanceTarget: 520 })).toBe(false);
  });

  it("resets the full cooldown and distance requirement after an encounter", () => {
    const next = completeEncounterSchedule(
      { lastEncounterAt: 0, distanceSinceEncounter: 1000, distanceTarget: 520 },
      90_000,
      () => 0,
    );
    expect(next).toEqual({ lastEncounterAt: 90_000, distanceSinceEncounter: 0, distanceTarget: 520 });
    expect(isEncounterReady(next, 180_000)).toBe(false);
  });

  it("randomly offers fictional phishing-email and malware response mini-games", () => {
    const phishing = pickCyberEncounter(() => 0);
    expect(phishing.kind).toBe("email");
    expect(phishing.sender).toBeTruthy();
    expect(phishing.choices.filter((choice) => choice.correct)).toHaveLength(1);

    const malware = pickCyberEncounter(() => 0.99);
    expect(["malware", "taxonomy"]).toContain(malware.kind);
    expect(malware.message.length).toBeGreaterThan(20);
    expect(malware.choices.filter((choice) => choice.correct)).toHaveLength(1);
  });
});
