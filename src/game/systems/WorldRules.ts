import * as Phaser from "phaser";

export {
  SAFE_TOWN,
  STUDY_SAFE_ZONE,
  isInsideSafeTown,
  isInsideSafeZone,
  isInsideStudySafeZone,
} from "./SafeZones";

export const WORLD_BOUNDS = { width: 3800, height: 3200 };

export function isWithinWorld(x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x <= WORLD_BOUNDS.width && y <= WORLD_BOUNDS.height;
}

export function clampToWorld(x: number, y: number, margin = 40): Phaser.Math.Vector2 {
  return new Phaser.Math.Vector2(
    Phaser.Math.Clamp(x, margin, WORLD_BOUNDS.width - margin),
    Phaser.Math.Clamp(y, margin, WORLD_BOUNDS.height - margin),
  );
}
