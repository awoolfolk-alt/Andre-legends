import { describe, expect, it } from "vitest";
import { SECURITY_PLUS_STATIONS } from "./securityPlus";

describe("Security+ study stations", () => {
  it("uses unique glossary terms as stable React keys", () => {
    for (const station of SECURITY_PLUS_STATIONS) {
      const terms = station.terms.map(({ term }) => term);
      expect(new Set(terms).size, `${station.id} glossary`).toBe(terms.length);
    }
  });
});
