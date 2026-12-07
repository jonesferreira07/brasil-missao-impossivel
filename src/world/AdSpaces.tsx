import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { ADS_CONTACT, AD_SLOTS, type AdSlot } from '../game/ads';
import { useStaticObstacles } from './useObstacles';

const OUT_W = 10,
  OUT_H = 4;

function drawAd(g: CanvasRenderingContext2D, W: number, H: number, slot: AdSlot, img?: HTMLImageElement) {
  const sp = slot.sponsor;
  if (sp && img) {
    const k = Math.max(W / img.width, H / img.height);
    const w = img.width * k,
      h = img.height * k;
    g.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
    return;
  }
  const tall = H > W;
  if (sp) {
    g.fillStyle = sp.bg ?? '#ffffff';
    g.fillRect(0, 0, W, H);
    const lines = sp.lines ?? [sp.name];
    g.fillStyle = sp.fg ?? '#111111';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let size = (H * 0.7) / lines.length / 1.2;
    for (const l of lines) {
      g.font = `900 ${size}px Arial Black, Arial, sans-serif`;
      const m = g.measureText(l).width;
      if (m > W * 0.9) size *= (W * 0.9) / m;
    }
    g.font = `900 ${size}px Arial Black, Arial, sans-serif`;
    lines.forEach((l, i) => g.fillText(l, W / 2, H / 2 + (i - (lines.length - 1) / 2) * size * 1.2));
    return;
  }
  // Espaço disponível
  g.fillStyle = '#0b1d2e';
  g.fillRect(0, 0, W, H);
  const band = Math.round(H * (tall ? 0.07 : 0.12));
  for (const y of [0, H - band]) {
    for (let x = -band; x < W + band; x += band) {
      g.fillStyle = '#f2c230';
      g.beginPath();
      g.moveTo(x, y + band);
      g.lineTo(x + band / 2, y);
      g.lineTo(x + band, y);
      g.lineTo(x + band / 2, y + band);
      g.fill();
    }
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const fit = (t: string, size: number, maxW: number, weight = '900') => {
    g.font = `${weight} ${size}px Arial Black, Arial, sans-serif`;
    const m = g.measureText(t).width;
    if (m > maxW) g.font = `${weight} ${(size * maxW) / m}px Arial Black, Arial, sans-serif`;
  };
  const cx = W / 2;
  g.fillStyle = '#f2c230';
  fit('ESPAÇO DISPONÍVEL', H * (tall ? 0.045 : 0.09), W * 0.8);
  g.fillText('ESPAÇO DISPONÍVEL', cx, H * (tall ? 0.16 : 0.27));
  g.fillStyle = '#ffffff';
  if (tall) {
    fit('SEU', H * 0.12, W * 0.85);
    g.fillText('SEU', cx, H * 0.33);
    fit('ANÚNCIO', H * 0.12, W * 0.85);
    g.fillText('ANÚNCIO', cx, H * 0.46);
    fit('AQUI', H * 0.12, W * 0.85);
    g.fillText('AQUI', cx, H * 0.59);
  } else {
    fit(ADS_CONTACT.headline, H * 0.24, W * 0.86);
    g.fillText(ADS_CONTACT.headline, cx, H * 0.5);
  }
  g.fillStyle = '#cfe3f2';
  fit(ADS_CONTACT.sub, H * (tall ? 0.035 : 0.075), W * 0.86, '700');
  g.fillText(ADS_CONTACT.sub, cx, H * (tall ? 0.74 : 0.72));
  g.fillStyle = '#f2c230';
  fit(`ESPAÇO ${String(slot.num).padStart(2, '0')}`, H * (tall ? 0.04 : 0.07), W * 0.4);
  g.fillText(`ESPAÇO ${String(slot.num).padStart(2, '0')}`, cx, H * (tall ? 0.84 : 0.8));
}

function useAdTexture(slot: AdSlot, W: number, H: number) {
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    drawAd(c.getContext('2d')!, W, H, slot);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [slot, W, H]);
  useEffect(() => {
    const src = slot.sponsor?.image;
    if (!src) return;
    const img = new Image();
    img.onload = () => {
      const c = tex.image as HTMLCanvasElement;
      drawAd(c.getContext('2d')!, W, H, slot, img);
      tex.needsUpdate = true;
    };
    img.src = /^https?:/.test(src) ? src : new URL(src.replace(/^\//, ''), document.baseURI).href;
  }, [slot, tex, W, H]);
  return tex;
}

function Outdoor({ slot }: { slot: AdSlot }) {
  const tex = useAdTexture(slot, 1500, 600);
  return (
    <group position={slot.pos} rotation={[0, slot.rot, 0]}>
      {/* moldura */}
      <mesh position={[0, 7.5, -0.12]} castShadow>
        <boxGeometry args={[OUT_W + 0.4, OUT_H + 0.4, 0.2]} />
        <meshStandardMaterial color="#e9ecef" roughness={0.5} />
      </mesh>
      <mesh position={[0, 7.5, -0.01]}>
        <planeGeometry args={[OUT_W, OUT_H]} />
        <meshStandardMaterial map={tex} emissive="#ffffff" emissiveMap={tex} emissiveIntensity={0.3} />
      </mesh>
      {/* coluna única em "T" */}
      <mesh position={[0, 2.75, -0.25]} castShadow>
        <cylinderGeometry args={[0.22, 0.28, 5.5, 10]} />
        <meshStandardMaterial color="#8a9097" />
      </mesh>
      {/* passarela e refletores */}
      <mesh position={[0, 5.2, 0.35]}>
        <boxGeometry args={[OUT_W, 0.1, 0.7]} />
        <meshStandardMaterial color="#8a9097" />
      </mesh>
      {[-3.3, 0, 3.3].map((x) => (
        <group key={x} position={[x, 5.25, 0.7]}>
          <mesh position={[0, 0.35, 0]} rotation={[0.6, 0, 0]}>
            <boxGeometry args={[0.5, 0.18, 0.3]} />
            <meshStandardMaterial color="#3d4248" emissive="#fff6c8" emissiveIntensity={0.15} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Empena({ slot }: { slot: AdSlot }) {
  const [w, h] = slot.size ?? [12, 15];
  const tex = useAdTexture(slot, 900, Math.round((900 * h) / w));
  const y = h / 2 + 3;
  return (
    <group position={slot.pos} rotation={[0, slot.rot, 0]}>
      <mesh position={[0, y, 0.02]}>
        <planeGeometry args={[w + 0.5, h + 0.5]} />
        <meshStandardMaterial color="#f4f4f2" polygonOffset polygonOffsetFactor={-4} />
      </mesh>
      <mesh position={[0, y, 0.05]}>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial map={tex} emissive="#ffffff" emissiveMap={tex} emissiveIntensity={0.25} polygonOffset polygonOffsetFactor={-6} />
      </mesh>
    </group>
  );
}

export function AdSpaces() {
  useStaticObstacles(AD_SLOTS.filter((s) => s.kind === 'outdoor').map((s) => [s.pos[0], s.pos[2], 0.4] as [number, number, number]));
  return (
    <>
      {AD_SLOTS.map((s) => (s.kind === 'outdoor' ? <Outdoor key={s.id} slot={s} /> : <Empena key={s.id} slot={s} />))}
    </>
  );
}

/** Ponto de interação no chão em frente ao anúncio. */
export function adInteractPoint(s: AdSlot): [number, number] {
  const d = s.kind === 'outdoor' ? 3 : 5;
  return [s.pos[0] + Math.sin(s.rot) * d, s.pos[2] + Math.cos(s.rot) * d];
}
