import * as THREE from 'three';

export type BoardThemeId = 'walnut' | 'obsidian' | 'marble';

export interface BoardThemeSpec {
  id: BoardThemeId;
  label: string;
  lightSquareHex: string;
  darkSquareHex: string;
  frameHex: string;
  trimHex: number;
  whitePieceColor: number;
  whitePieceRoughness: number;
  whitePieceMetalness: number;
  blackPieceColor: number;
  blackPieceRoughness: number;
  blackPieceMetalness: number;
  accentMetalColor: number;
  tableHex: string;
  bgColor: number;
}

export const BOARD_THEMES: Record<BoardThemeId, BoardThemeSpec> = {
  walnut: {
    id: 'walnut',
    label: 'Royal Walnut',
    lightSquareHex: '#DFC7A2',
    darkSquareHex: '#5B3A24',
    frameHex: '#2E1D13',
    trimHex: 0xd4a853,
    whitePieceColor: 0xf2e9d8,
    whitePieceRoughness: 0.26,
    whitePieceMetalness: 0.04,
    blackPieceColor: 0x241914,
    blackPieceRoughness: 0.24,
    blackPieceMetalness: 0.08,
    accentMetalColor: 0xd8b15e,
    tableHex: '#1A130F',
    bgColor: 0x0b0e14,
  },
  obsidian: {
    id: 'obsidian',
    label: 'Obsidian & Brass',
    lightSquareHex: '#9AA3AE',
    darkSquareHex: '#1D222A',
    frameHex: '#11151B',
    trimHex: 0xc9a04e,
    whitePieceColor: 0xdce2ea,
    whitePieceRoughness: 0.22,
    whitePieceMetalness: 0.65,
    blackPieceColor: 0x181c24,
    blackPieceRoughness: 0.28,
    blackPieceMetalness: 0.52,
    accentMetalColor: 0xe2bc6b,
    tableHex: '#0F1319',
    bgColor: 0x090c11,
  },
  marble: {
    id: 'marble',
    label: 'Carrara & Verde',
    lightSquareHex: '#ECEAE4',
    darkSquareHex: '#23463B',
    frameHex: '#172923',
    trimHex: 0xd4b678,
    whitePieceColor: 0xf7f4ee,
    whitePieceRoughness: 0.18,
    whitePieceMetalness: 0.03,
    blackPieceColor: 0x1a2824,
    blackPieceRoughness: 0.20,
    blackPieceMetalness: 0.08,
    accentMetalColor: 0xdfc182,
    tableHex: '#121817',
    bgColor: 0x0b1011,
  },
};

// Deterministic pseudo-random generator for crisp repeatable procedural grain
function mulberry32(seed: number) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createSurfaceTexture(
  baseHex: string,
  style: 'wood' | 'stone' | 'marble',
  seed: number,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(seed);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  if (style === 'wood') {
    // Rich cathedral wood fibers & warm pore variations
    for (let i = 0; i < 160; i++) {
      const y = (i / 160) * size;
      const dark = rand() > 0.45;
      ctx.strokeStyle = dark
        ? `rgba(18, 9, 4, ${0.04 + rand() * 0.08})`
        : `rgba(255, 232, 198, ${0.03 + rand() * 0.06})`;
      ctx.lineWidth = 1 + rand() * 3.2;
      ctx.beginPath();
      const waveAmp = 3 + rand() * 9;
      const waveFreq = 0.008 + rand() * 0.012;
      const phase = rand() * Math.PI * 2;
      for (let x = 0; x <= size; x += 16) {
        const dy = Math.sin(x * waveFreq + phase) * waveAmp;
        if (x === 0) ctx.moveTo(x, y + dy);
        else ctx.lineTo(x, y + dy);
      }
      ctx.stroke();
    }
    // Fine longitudinal wood pores
    for (let i = 0; i < 420; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const len = 14 + rand() * 38;
      ctx.fillStyle = `rgba(15, 7, 3, ${0.04 + rand() * 0.06})`;
      ctx.fillRect(x, y, len, 1.2);
    }
  } else if (style === 'marble') {
    // Soft mineral clouds + diagonal crystalline marble veins
    for (let i = 0; i < 28; i++) {
      const gx = rand() * size;
      const gy = rand() * size;
      const r = 60 + rand() * 140;
      const grad = ctx.createRadialGradient(gx, gy, 4, gx, gy, r);
      const isLight = rand() > 0.5;
      grad.addColorStop(0, isLight ? 'rgba(255,255,255,0.08)' : 'rgba(10,16,14,0.09)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
    for (let v = 0; v < 14; v++) {
      ctx.strokeStyle = v % 3 === 0
        ? `rgba(220, 200, 155, ${0.10 + rand() * 0.12})`
        : `rgba(255, 255, 255, ${0.08 + rand() * 0.12})`;
      ctx.lineWidth = 0.7 + rand() * 2.2;
      ctx.beginPath();
      let x = rand() * size;
      let y = 0;
      ctx.moveTo(x, y);
      while (y < size) {
        y += 18 + rand() * 22;
        x += (rand() - 0.42) * 32;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else {
    // Honed obsidian / brushed slate micro-speckle
    for (let i = 0; i < 1800; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const bright = rand() > 0.5;
      ctx.fillStyle = bright
        ? `rgba(255, 255, 255, ${0.02 + rand() * 0.045})`
        : `rgba(0, 0, 0, ${0.04 + rand() * 0.07})`;
      ctx.fillRect(x, y, 1 + rand() * 2.5, 1 + rand() * 2.5);
    }
    for (let i = 0; i < 45; i++) {
      const y = rand() * size;
      ctx.strokeStyle = `rgba(255,255,255,${0.015 + rand() * 0.025})`;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y + (rand() - 0.5) * 14);
      ctx.stroke();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = Math.min(8, maxAnisotropy);
  texture.needsUpdate = true;
  return texture;
}

export function createCoordinateStripTexture(
  labels: string[],
  frameHex: string,
  textColor: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const width = 1024;
  const height = 128;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = frameHex;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = textColor;
  ctx.font = '600 44px "Cinzel", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const cellW = width / labels.length;
  labels.forEach((label, idx) => {
    ctx.fillText(label, cellW * idx + cellW / 2, height / 2 + 2);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createRadialShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.5);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.34)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
