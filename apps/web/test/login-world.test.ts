// Login world map (docs/specs/FRONT_LOGIN_REDESIGN_SPEC.md, decision 2026-12-11): dots, cities and the Hub beacon. Pure.
import { describe, it, expect } from 'vitest';
import { COLS, ROWS, isLand, project, landDots, CITIES, HUB, arcPath } from '@/lib/ui/worldDots';

describe('login world map', () => {
  it('is a 72 × 27 grid of 5° cells from 80°N to 55°S', () => {
    expect([COLS, ROWS]).toEqual([72, 27]);
    expect(project(-180, 80)).toEqual({ x: 0, y: 0 });
    expect(project(180, -55)).toEqual({ x: 720, y: 270 });
  });
  it('known land is land', () => {
    for (const [name, lon, lat] of [['Hyderabad', 78.5, 17.4], ['Sahara', 10, 25], ['Brazil', -50, -10], ['Siberia', 100, 62], ['Australia', 135, -25], ['Kansas', -98, 38], ['Greenland', -40, 72], ['Germany', 10, 51]] as const)
      expect(isLand(lon, lat), name).toBe(true);
  });
  it('known ocean is not land', () => {
    for (const [name, lon, lat] of [['Gulf of Guinea', 0, 2], ['mid Pacific', -150, 0], ['mid Atlantic', -35, 30], ['Indian Ocean', 75, -20], ['Southern Ocean', 0, -50], ['Arabian Sea', 64, 15], ['Bay of Bengal', 88, 14]] as const)
      expect(isLand(lon, lat), name).toBe(false);
  });
  it('every city and the Hub sit on land, and the Hub is Hyderabad', () => {
    expect(HUB).toMatchObject({ name: 'Hyderabad' });
    for (const c of [...CITIES, HUB]) expect(isLand(c.lon, c.lat), c.name).toBe(true);
    expect(CITIES.length).toBeGreaterThanOrEqual(8);
    expect(new Set(CITIES.map(c => Math.sign(c.lon))).size).toBe(2); // both hemispheres
  });
  it('dots cover the continents only (a few hundred, not the whole grid)', () => {
    const d = landDots();
    expect(d.length).toBeGreaterThan(450);
    expect(d.length).toBeLessThan(COLS * ROWS * 0.45);
  });
  it('each arc starts at its city and ends at the Hub', () => {
    const c = CITIES[0];
    const a = project(c.lon, c.lat), h = project(HUB.lon, HUB.lat);
    const p = arcPath(c);
    expect(p.startsWith(`M${a.x} ${a.y} Q`)).toBe(true);
    expect(p.endsWith(` ${h.x} ${h.y}`)).toBe(true);
  });
});
