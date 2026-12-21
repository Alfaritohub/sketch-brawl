import {
  CELL_PX,
  DRAW_SIZE,
  GRID_SIZE,
  MIN_BODY_CELLS,
  MIN_WEAPON_CELLS,
  WORLD_CELL,
  WORLD_SPRITE_SIZE,
  type CompiledMaskData,
  type FighterBlueprintPayload,
  type GridCell
} from '@sketch-brawl/shared';

export type DrawLayer = 'body' | 'weapon' | 'proj';

export interface LocalFighterBlueprint {
  id: 0 | 1;
  name: string;
  accent: string;
  bodyCanvas: HTMLCanvasElement;
  weaponCanvas: HTMLCanvasElement;
  projCanvas: HTMLCanvasElement;
  bodyHistory: ImageData[];
  weaponHistory: ImageData[];
  projHistory: ImageData[];
  compiled: CompiledMaskData;
}

export function createOffscreen(w = DRAW_SIZE, h = DRAW_SIZE): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d', { willReadFrequently: true });
  return c;
}

export function compileMask(canvas: HTMLCanvasElement): {
  grid: number[];
  cells: GridCell[];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  maxReach: number;
} {
  const data = canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, DRAW_SIZE, DRAW_SIZE).data;
  const grid = new Array<number>(GRID_SIZE * GRID_SIZE).fill(0);
  const cells: GridCell[] = [];
  let minX = GRID_SIZE;
  let maxX = -1;
  let minY = GRID_SIZE;
  let maxY = -1;
  let maxReach = 0;
  const centerG = GRID_SIZE / 2;

  for (let gy = 0; gy < GRID_SIZE; gy++) {
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      let filled = 0;
      for (let py = 0; py < CELL_PX; py++) {
        for (let px = 0; px < CELL_PX; px++) {
          const idx = ((gy * CELL_PX + py) * DRAW_SIZE + (gx * CELL_PX + px)) * 4 + 3;
          if (data[idx] > 40) filled++;
        }
      }
      if (filled >= 3) {
        grid[gy * GRID_SIZE + gx] = 1;
        cells.push({ gx, gy });
        if (gx < minX) minX = gx;
        if (gx > maxX) maxX = gx;
        if (gy < minY) minY = gy;
        if (gy > maxY) maxY = gy;
        const d = Math.hypot(gx - centerG, gy - centerG) * WORLD_CELL;
        if (d > maxReach) maxReach = d;
      }
    }
  }
  return { grid, cells, minX, maxX, minY, maxY, maxReach };
}

export function compileBlueprint(bp: LocalFighterBlueprint): CompiledMaskData {
  const b = compileMask(bp.bodyCanvas);
  const w = compileMask(bp.weaponCanvas);
  const p = compileMask(bp.projCanvas);
  const centerG = GRID_SIZE / 2;

  const massNorm = Math.max(0, Math.min(1, (b.cells.length - 40) / 520));
  const weapNorm = Math.max(0, Math.min(1, (w.cells.length - 15) / 260));
  const reachNorm = Math.max(0, Math.min(1, (w.maxReach - 18) / 56));
  const projNorm = Math.max(0, Math.min(1, (p.cells.length - 12) / 200));

  const compiled: CompiledMaskData = {
    bodyGrid: b.grid,
    bodyCells: b.cells,
    weaponCells: w.cells,
    bodyCount: b.cells.length,
    weaponCount: w.cells.length,
    projCount: p.cells.length,
    validBody: b.cells.length >= MIN_BODY_CELLS,
    validWeapon: w.cells.length >= MIN_WEAPON_CELLS,
    validProj: p.cells.length >= 6,
    massNorm,
    weapNorm,
    reachNorm,
    maxReachPx: Math.max(24, w.maxReach),
    weight: 0.78 + massNorm * 0.55,
    moveSpeed: 420 - massNorm * 105,
    jumpPower: 665 - massNorm * 75,
    attackStartup: 0.045 + weapNorm * 0.085,
    attackActive: 0.11 + weapNorm * 0.06,
    attackRecovery: 0.11 + weapNorm * 0.16,
    attackDamage: Math.round(7 + weapNorm * 11 + reachNorm * 3),
    projDamage: Math.round(6 + projNorm * 9),
    projSpeed: 640 - projNorm * 180,
    baseKnockback: 250 + weapNorm * 195,
    kbScaling: 2.8 + weapNorm * 1.9,
    feetOffsetY: b.maxY >= 0 ? (b.maxY + 1 - centerG) * WORLD_CELL : WORLD_SPRITE_SIZE * 0.42,
    headOffsetY: b.minY < GRID_SIZE ? (b.minY - centerG) * WORLD_CELL : -WORLD_SPRITE_SIZE * 0.42,
    halfWidth: b.maxX >= 0 ? Math.max(14, (b.maxX - b.minX + 1) * WORLD_CELL * 0.5) : 26
  };
  bp.compiled = compiled;
  return compiled;
}

export function serializeBlueprint(bp: LocalFighterBlueprint): FighterBlueprintPayload {
  compileBlueprint(bp);
  return {
    slot: bp.id,
    name: bp.name,
    accent: bp.accent,
    bodyPng: bp.bodyCanvas.toDataURL('image/png'),
    weaponPng: bp.weaponCanvas.toDataURL('image/png'),
    projPng: bp.projCanvas.toDataURL('image/png'),
    compiled: bp.compiled
  };
}

export function applyBlueprintPayload(bp: LocalFighterBlueprint, payload: FighterBlueprintPayload, onReady: () => void): void {
  bp.name = payload.name || bp.name;
  bp.compiled = payload.compiled;

  let loaded = 0;
  const done = () => {
    loaded++;
    if (loaded === 3) {
      compileBlueprint(bp);
      onReady();
    }
  };

  const loadInto = (canvas: HTMLCanvasElement, dataUrl: string) => {
    const img = new Image();
    img.onload = () => {
      const ctx = canvas.getContext('2d')!;
      ctx.clearRect(0, 0, DRAW_SIZE, DRAW_SIZE);
      ctx.drawImage(img, 0, 0, DRAW_SIZE, DRAW_SIZE);
      done();
    };
    img.onerror = done;
    img.src = dataUrl;
  };

  loadInto(bp.bodyCanvas, payload.bodyPng);
  loadInto(bp.weaponCanvas, payload.weaponPng);
  loadInto(bp.projCanvas, payload.projPng);
}
