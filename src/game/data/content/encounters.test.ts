import { describe, expect, it } from "vitest";
import {
  advanceEncounterSchedule,
  completeEncounterSchedule,
  createEncounterSchedule,
  ENCOUNTER_INTERVALS_MS,
  isEncounterReady,
  isEncounterSchedule,
  pickCyberEncounter,
  startEncounterSchedule,
} from "./encounters";

describe("random cyber awareness encounters", () => {
  it("fires after 20 seconds, then 40 seconds, then repeats after a 45-second gap", () => {
    let schedule = startEncounterSchedule(createEncounterSchedule());
    expect(ENCOUNTER_INTERVALS_MS).toEqual([20_000, 40_000, 45_000]);

    schedule = advanceEncounterSchedule(schedule, 19_999);
    expect(isEncounterReady(schedule)).toBe(false);
    schedule = advanceEncounterSchedule(schedule, 1);
    expect(isEncounterReady(schedule)).toBe(true);

    schedule = completeEncounterSchedule(schedule);
    schedule = advanceEncounterSchedule(schedule, 39_999);
    expect(isEncounterReady(schedule)).toBe(false);
    schedule = advanceEncounterSchedule(schedule, 1);
    expect(isEncounterReady(schedule)).toBe(true);

    schedule = completeEncounterSchedule(schedule);
    schedule = advanceEncounterSchedule(schedule, 45_000);
    expect(isEncounterReady(schedule)).toBe(true);
    schedule = completeEncounterSchedule(schedule);
    expect(schedule).toEqual({ started: true, intervalIndex: 0, elapsedMs: 0 });
    expect(isEncounterReady(schedule)).toBe(false);
  });

  it("does not count time before the schedule starts and validates persisted state", () => {
    const idle = advanceEncounterSchedule(createEncounterSchedule(), 30_000);
    expect(idle).toEqual({ started: false, intervalIndex: 0, elapsedMs: 0 });

    const started = advanceEncounterSchedule(startEncounterSchedule(idle), -20);
    expect(started.elapsedMs).toBe(0);
    expect(isEncounterSchedule(started)).toBe(true);
    expect(isEncounterSchedule({ started: true, intervalIndex: 3, elapsedMs: 0 })).toBe(false);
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
