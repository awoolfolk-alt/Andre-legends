export const SAFE_TOWN = {
  left: 420,
  right: 1810,
  top: 470,
  bottom: 1540,
};

export const STUDY_SAFE_ZONE = {
  left: 400,
  right: 2140,
  top: 2200,
  bottom: 2700,
};

export function isInsideStudySafeZone(x: number, y: number): boolean {
  return x >= STUDY_SAFE_ZONE.left && x <= STUDY_SAFE_ZONE.right &&
    y >= STUDY_SAFE_ZONE.top && y <= STUDY_SAFE_ZONE.bottom;
}

export function isInsideSafeTown(x: number, y: number): boolean {
  return x >= SAFE_TOWN.left && x <= SAFE_TOWN.right &&
    y >= SAFE_TOWN.top && y <= SAFE_TOWN.bottom;
}

export function isInsideSafeZone(x: number, y: number): boolean {
  return isInsideSafeTown(x, y) || isInsideStudySafeZone(x, y);
}
