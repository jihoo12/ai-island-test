import * as THREE from 'three';

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export function createGrassTexture(maxAnisotropy: number, repeat = 1): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#6da058';
  ctx.fillRect(0, 0, 256, 256);

  // Organic mossy mottling
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 420; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 4 + rand() * 14;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(132, 178, 96, 0.22)' : 'rgba(72, 118, 62, 0.2)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine grass blade strokes
  for (let i = 0; i < 950; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const h = 4 + rand() * 7;
    ctx.strokeStyle = rand() > 0.45 ? 'rgba(155, 198, 108, 0.35)' : 'rgba(64, 105, 56, 0.32)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 3, y - h);
    ctx.stroke();
  }

  return finalizeColorTexture(canvas, maxAnisotropy, repeat, repeat);
}

export function createSandTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#dfd0a8';
  ctx.fillRect(0, 0, 256, 256);

  let seed = 4242;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Wind ripples
  ctx.strokeStyle = 'rgba(189, 169, 125, 0.26)';
  ctx.lineWidth = 3;
  for (let y = 8; y < 256; y += 16) {
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 16) {
      const yy = y + Math.sin((x / 256) * Math.PI * 4) * 2.5;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }

  // Mineral grains
  for (let i = 0; i < 1600; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255, 248, 224, 0.45)' : 'rgba(163, 141, 101, 0.35)';
    ctx.fillRect(x, y, 1.5, 1.5);
  }

  return finalizeColorTexture(canvas, maxAnisotropy, 4, 4);
}

export function createWoodPlankTexture(maxAnisotropy: number, baseHex = '#9e6f47'): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  let seed = 9001;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Horizontal grain streaks
  for (let i = 0; i < 160; i++) {
    const y = rand() * 256;
    ctx.strokeStyle = rand() > 0.45 ? 'rgba(65, 38, 18, 0.22)' : 'rgba(220, 178, 130, 0.16)';
    ctx.lineWidth = 1 + rand() * 2.2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(85, y + (rand() - 0.5) * 6, 170, y + (rand() - 0.5) * 6, 256, y);
    ctx.stroke();
  }

  // Plank joints
  ctx.strokeStyle = 'rgba(42, 24, 12, 0.35)';
  ctx.lineWidth = 2;
  for (let y = 64; y < 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createBarkTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 256);
  ctx.fillStyle = '#5e4332';
  ctx.fillRect(0, 0, 128, 256);

  let seed = 7711;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 120; i++) {
    const x = rand() * 128;
    const y = rand() * 256;
    const h = 18 + rand() * 44;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(42, 28, 20, 0.4)' : 'rgba(116, 86, 64, 0.28)';
    ctx.fillRect(x, y, 2 + rand() * 4, h);
  }

  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createStoneTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#8b918c';
  ctx.fillRect(0, 0, 256, 256);

  let seed = 5512;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 700; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 1.5 + rand() * 7;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(218, 224, 218, 0.22)' : 'rgba(64, 70, 68, 0.24)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createShingleTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#8f4d39';
  ctx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const cols = 6;
  const rh = 256 / rows;
  const cw = 256 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const shade = ((r * 7 + c * 13) % 5) * 6 - 12;
      ctx.fillStyle = `rgb(${144 + shade}, ${78 + Math.round(shade * 0.5)}, ${58 + Math.round(shade * 0.4)})`;
      ctx.fillRect(c * cw + offset + 1, r * rh + 1, cw - 2, rh - 2);
      ctx.strokeStyle = 'rgba(48, 22, 14, 0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(c * cw + offset + 1, r * rh + 1, cw - 2, rh - 2);
    }
  }

  return finalizeColorTexture(canvas, maxAnisotropy, 2, 2);
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(12, 22, 16, 0.52)');
  grad.addColorStop(0.55, 'rgba(12, 22, 16, 0.22)');
  grad.addColorStop(1, 'rgba(12, 22, 16, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/** Generate a crisp carved wooden signboard texture with wrapped Korean/English text. */
export function createSignTextTexture(text: string, maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256);

  // Warm parchment-cedar board background
  ctx.fillStyle = '#dfc393';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle horizontal wood grain
  ctx.strokeStyle = 'rgba(122, 82, 42, 0.14)';
  ctx.lineWidth = 3;
  for (let y = 14; y < 256; y += 22) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y + ((y % 44) - 22) * 0.15);
    ctx.stroke();
  }

  // Carved inner border
  ctx.strokeStyle = '#6c4928';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 484, 228);
  ctx.strokeStyle = 'rgba(255, 245, 222, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(23, 23, 466, 210);

  // Wrap text cleanly into max 3 lines
  const clean = (text || '작은 섬').trim();
  ctx.fillStyle = '#2d1c0e';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const fontSize = clean.length > 26 ? 32 : clean.length > 14 ? 38 : 46;
  ctx.font = `700 ${fontSize}px "Noto Sans KR", "Outfit", sans-serif`;

  const maxWidth = 420;
  const lines: string[] = [];
  let current = '';

  for (const ch of clean) {
    const test = current + ch;
    if (ctx.measureText(test).width > maxWidth && current.length > 0) {
      lines.push(current.trim());
      current = ch;
      if (lines.length === 2) break;
    } else {
      current = test;
    }
  }
  if (current.trim() && lines.length < 3) {
    lines.push(current.trim());
  }

  const lineHeight = fontSize * 1.28;
  const startY = 128 - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((line, idx) => {
    ctx.fillText(line, 256, startY + idx * lineHeight);
  });

  return finalizeColorTexture(canvas, maxAnisotropy);
}
