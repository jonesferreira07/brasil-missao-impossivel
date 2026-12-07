import * as THREE from 'three';

const cache = new Map<string, THREE.CanvasTexture>();

export interface TextOpts {
  w?: number;
  h?: number;
  bg?: string;
  fg?: string;
  font?: string;
  border?: string;
  weight?: string;
  align?: 'center' | 'left';
  pad?: number;
}

/** Gera (e guarda em cache) uma textura de texto em canvas — sem fontes externas. */
export function textTexture(key: string, lines: string[], o: TextOpts = {}): THREE.CanvasTexture {
  const ck = key + '|' + lines.join('/');
  const hit = cache.get(ck);
  if (hit) return hit;
  const w = o.w ?? 512;
  const h = o.h ?? 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = o.bg ?? '#ffffff';
  g.fillRect(0, 0, w, h);
  if (o.border) {
    g.strokeStyle = o.border;
    g.lineWidth = Math.max(4, h * 0.05);
    g.strokeRect(g.lineWidth / 2, g.lineWidth / 2, w - g.lineWidth, h - g.lineWidth);
  }
  const pad = o.pad ?? w * 0.05;
  const font = o.font ?? 'Arial Black, Arial, Helvetica, sans-serif';
  const weight = o.weight ?? '900';
  let size = (h - pad) / lines.length / 1.15;
  g.fillStyle = o.fg ?? '#111';
  g.textBaseline = 'middle';
  g.textAlign = o.align ?? 'center';
  // ajusta o tamanho para caber na largura
  for (const l of lines) {
    g.font = `${weight} ${size}px ${font}`;
    const m = g.measureText(l).width;
    if (m > w - pad * 2) size *= (w - pad * 2) / m;
  }
  g.font = `${weight} ${size}px ${font}`;
  const lh = size * 1.15;
  const y0 = h / 2 - ((lines.length - 1) * lh) / 2;
  lines.forEach((l, i) => g.fillText(l, o.align === 'left' ? pad : w / 2, y0 + i * lh));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  cache.set(ck, t);
  return t;
}

let winTex: THREE.CanvasTexture | null = null;
/** Textura procedural de janelas para prédios. */
export function windowTexture(): THREE.CanvasTexture {
  if (winTex) return winTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < 4; x++) {
      const r = Math.random();
      g.fillStyle = r < 0.12 ? '#3a3a3a' : r < 0.3 ? '#9fb4c4' : '#6f8696';
      g.fillRect(x * 32 + 6, y * 32 + 8, 20, 18);
    }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  winTex = t;
  return t;
}

const decayCache = new Map<number, THREE.CanvasTexture>();
/**
 * Textura transparente de abandono para fachadas: manchas de infiltração, reboco descascado,
 * rachaduras e pichações — no lugar dos antigos blocos pretos de "queimado".
 */
export function decayTexture(variant: number): THREE.CanvasTexture {
  const v = variant % 3;
  const hit = decayCache.get(v);
  if (hit) return hit;
  const W = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = W;
  const g = c.getContext('2d')!;
  let seed = 11 + v * 97;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.clearRect(0, 0, W, W);
  // escorridos de infiltração (descem a partir do topo e de janelas)
  for (let i = 0; i < 16; i++) {
    const x = rnd() * W;
    const y = rnd() * W * 0.6;
    const len = 60 + rnd() * 220;
    const w = 6 + rnd() * 22;
    const grd = g.createLinearGradient(0, y, 0, y + len);
    grd.addColorStop(0, 'rgba(92,74,52,0.42)');
    grd.addColorStop(1, 'rgba(92,74,52,0)');
    g.fillStyle = grd;
    g.fillRect(x, y, w, len);
  }
  // reboco descascado (manchas claras irregulares com borda)
  for (let i = 0; i < 7; i++) {
    const cx = rnd() * W;
    const cy = W * 0.25 + rnd() * W * 0.7;
    const r = 10 + rnd() * 22;
    g.beginPath();
    for (let a = 0; a <= 12; a++) {
      const ang = (a / 12) * Math.PI * 2;
      const rr = r * (0.6 + rnd() * 0.5);
      const px = cx + Math.cos(ang) * rr * 1.4;
      const py = cy + Math.sin(ang) * rr;
      if (a === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    g.fillStyle = 'rgba(205,190,165,0.7)';
    g.fill();
    g.strokeStyle = 'rgba(140,120,96,0.5)';
    g.lineWidth = 2;
    g.stroke();
  }
  // rachaduras
  g.strokeStyle = 'rgba(55,48,42,0.7)';
  for (let i = 0; i < 5; i++) {
    let x = rnd() * W;
    let y = rnd() * W;
    g.lineWidth = 1.5 + rnd() * 1.5;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 7; k++) {
      x += (rnd() - 0.5) * 40;
      y += 12 + rnd() * 26;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  decayCache.set(v, t);
  return t;
}

let tarpTex: THREE.CanvasTexture | null = null;
/** Lona azul de obra com dobras e o aviso de obra parada. */
export function tarpTexture(): THREE.CanvasTexture {
  if (tarpTex) return tarpTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#2b6cb0';
  g.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 32) {
    const grd = g.createLinearGradient(x, 0, x + 32, 0);
    grd.addColorStop(0, 'rgba(0,0,0,0.18)');
    grd.addColorStop(0.5, 'rgba(255,255,255,0.10)');
    grd.addColorStop(1, 'rgba(0,0,0,0.18)');
    g.fillStyle = grd;
    g.fillRect(x, 0, 32, 256);
  }
  g.fillStyle = '#f2c230';
  g.fillRect(28, 96, 200, 64);
  g.fillStyle = '#1b1b1b';
  g.font = '900 26px Arial Black, Arial, sans-serif';
  g.textAlign = 'center';
  g.fillText('OBRA PARADA', 128, 124);
  g.font = '700 17px Arial, sans-serif';
  g.fillText('previsão: em breve', 128, 148);
  tarpTex = new THREE.CanvasTexture(c);
  tarpTex.colorSpace = THREE.SRGBColorSpace;
  return tarpTex;
}

const grafCache = new Map<number, THREE.CanvasTexture>();
const TAGS: [string, string][] = [
  ['CADÊ MEU IMPOSTO?', '#e63946'],
  ['OBRA PARADA', '#2563eb'],
  ['VOLTO LOGO (2014)', '#16a34a'],
  ['MANUTENÇÃO: NUNCA', '#9333ea'],
];
/** Pichação (fundo transparente), aplicada perto do chão em tamanho fixo. */
export function graffitiTexture(variant: number): THREE.CanvasTexture {
  const v = variant % TAGS.length;
  const hit = grafCache.get(v);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d')!;
  const [txt, col] = TAGS[v];
  g.translate(256, 70);
  g.rotate(-0.05);
  g.font = 'italic 900 54px Arial Black, Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 8;
  g.strokeStyle = 'rgba(25,25,25,0.6)';
  g.strokeText(txt, 0, 0, 480);
  g.fillStyle = col;
  g.fillText(txt, 0, 0, 480);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  grafCache.set(v, t);
  return t;
}

let netTex: THREE.CanvasTexture | null = null;
/** Tela de proteção de obra (verde, semitransparente, com trama). */
export function netTexture(): THREE.CanvasTexture {
  if (netTex) return netTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(38,120,70,0.55)';
  g.fillRect(0, 0, 64, 64);
  g.strokeStyle = 'rgba(20,70,40,0.9)';
  g.lineWidth = 3;
  for (let i = 0; i <= 64; i += 16) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i, 64);
    g.moveTo(0, i);
    g.lineTo(64, i);
    g.stroke();
  }
  netTex = new THREE.CanvasTexture(c);
  netTex.wrapS = netTex.wrapT = THREE.RepeatWrapping;
  netTex.colorSpace = THREE.SRGBColorSpace;
  return netTex;
}

let hoardTex: THREE.CanvasTexture | null = null;
/** Tapume de madeira com faixa zebrada e aviso. */
export function hoardingTexture(): THREE.CanvasTexture {
  if (hoardTex) return hoardTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#c8a46a';
  g.fillRect(0, 0, 512, 128);
  g.strokeStyle = 'rgba(90,60,30,0.45)';
  g.lineWidth = 2;
  for (let x = 0; x < 512; x += 64) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, 128);
    g.stroke();
  }
  for (let x = -24; x < 512; x += 24) {
    g.fillStyle = (x / 24) % 2 ? '#f2c230' : '#1b1b1b';
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x + 24, 0);
    g.lineTo(x + 12, 16);
    g.lineTo(x - 12, 16);
    g.fill();
  }
  g.fillStyle = '#b3261e';
  g.font = '900 34px Arial Black, Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('OBRA • PROIBIDA A ENTRADA', 256, 72);
  hoardTex = new THREE.CanvasTexture(c);
  hoardTex.wrapS = THREE.RepeatWrapping;
  hoardTex.colorSpace = THREE.SRGBColorSpace;
  return hoardTex;
}
