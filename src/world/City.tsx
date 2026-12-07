import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { health } from '../economy/model';
import { useGame } from '../game/store';
import { decayTexture, graffitiTexture, hoardingTexture, netTexture, tarpTexture, textTexture, windowTexture } from '../game/textures';
import { BUILDINGS, COLLIDERS, ROADS, type Bld } from './layout';
import { useStaticObstacles } from './useObstacles';
import { AD_SLOTS } from '../game/ads';

export const useHealth = () => useGame((s) => Math.round(health(s.econ) * 20) / 20);

const mix = (a: string, b: string, t: number) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();

function Ground() {
  const h = useHealth();
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow position={[0, 0, 0]} renderOrder={-10}>
        <planeGeometry args={[460, 460]} />
        <meshStandardMaterial color={mix('#9b8b63', '#6c9a52', h)} depthWrite={false} />
      </mesh>
      {/* gramado da Esplanada */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow position={[0, 0.01, -20]} renderOrder={-9}>
        <planeGeometry args={[42, 226]} />
        <meshStandardMaterial color={mix('#8d8a55', '#4f9a3f', h)} depthWrite={false} />
      </mesh>
    </>
  );
}

function Roads() {
  const dashes = useMemo(() => {
    const arr: { x: number; z: number; r: number }[] = [];
    for (const r of ROADS) {
      const len = Math.hypot(r.x2 - r.x1, r.z2 - r.z1);
      const n = Math.floor(len / 9);
      const horiz = r.z1 === r.z2;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        arr.push({ x: r.x1 + (r.x2 - r.x1) * t, z: r.z1 + (r.z2 - r.z1) * t, r: horiz ? Math.PI / 2 : 0 });
      }
    }
    return arr;
  }, []);
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = new THREE.Object3D();
    dashes.forEach((d, i) => {
      m.position.set(d.x, 0.035, d.z);
      m.rotation.set(0, d.r, 0);
      m.updateMatrix();
      ref.current!.setMatrixAt(i, m.matrix);
    });
    ref.current!.instanceMatrix.needsUpdate = true;
  }, [dashes]);
  return (
    <group>
      {ROADS.map((r, i) => {
        const horiz = r.z1 === r.z2;
        const len = Math.hypot(r.x2 - r.x1, r.z2 - r.z1) + r.w;
        return (
          <group key={i}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(r.x1 + r.x2) / 2, 0.02, (r.z1 + r.z2) / 2]} receiveShadow renderOrder={-7}>
              <planeGeometry args={horiz ? [len, r.w] : [r.w, len]} />
              <meshStandardMaterial color="#2e3034" roughness={0.95} depthWrite={false} />
            </mesh>
            {/* calçadas */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(r.x1 + r.x2) / 2, 0.015, (r.z1 + r.z2) / 2]} receiveShadow renderOrder={-8}>
              <planeGeometry args={horiz ? [len, r.w + 4] : [r.w + 4, len]} />
              <meshStandardMaterial color="#9c968a" depthWrite={false} />
            </mesh>
          </group>
        );
      })}
      <instancedMesh ref={ref} args={[undefined, undefined, dashes.length]}>
        <boxGeometry args={[0.25, 0.02, 3]} />
        <meshBasicMaterial color="#e8d36b" />
      </instancedMesh>
    </group>
  );
}

function BuildingMesh({ b, h }: { b: Bld; h: number }) {
  const damaged = b.damage !== undefined && h < b.damage;
  const tex = useMemo(() => {
    if (b.kind === 'house') return null;
    const t = windowTexture().clone();
    t.repeat.set(Math.max(1, Math.round(Math.max(b.w, b.d) / 4)), Math.max(1, Math.round(b.h / 4)));
    t.needsUpdate = true;
    return t;
  }, [b]);
  const sign = useMemo(() => (b.label ? textTexture('min', b.label.length > 30 ? splitLabel(b.label) : [b.label], { w: 1024, h: 192, bg: '#1b4d3e', fg: '#f6f1dc', border: '#e3b23c' }) : null), [b.label]);
  const color = damaged ? mix(b.color, '#6b5f52', 0.22) : b.color;
  const signPos = useMemo((): { p: [number, number, number]; r: number } | null => {
    if (!b.face) return null;
    const y = b.kind === 'ministry' ? b.h - 3 : b.h - 1.6;
    switch (b.face) {
      case 'x+':
        return { p: [b.x + b.w / 2 + 0.05, y, b.z], r: Math.PI / 2 };
      case 'x-':
        return { p: [b.x - b.w / 2 - 0.05, y, b.z], r: -Math.PI / 2 };
      case 'z+':
        return { p: [b.x, y, b.z + b.d / 2 + 0.05], r: 0 };
      default:
        return { p: [b.x, y, b.z - b.d / 2 - 0.05], r: Math.PI };
    }
  }, [b]);
  return (
    <group>
      <mesh position={[b.x, b.h / 2, b.z]} castShadow receiveShadow>
        <boxGeometry args={[b.w, b.h, b.d]} />
        <meshStandardMaterial color={color} map={tex ?? undefined} roughness={0.85} />
      </mesh>
      {b.kind === 'house' && (
        <>
          <mesh position={[b.x, b.h + 1.6, b.z]} rotation={[0, Math.PI / 4, 0]} castShadow>
            <coneGeometry args={[b.w * 0.78, 3.2, 4]} />
            <meshStandardMaterial color={damaged ? '#6e5547' : b.roof ?? '#8a3b2a'} />
          </mesh>
          <mesh position={[b.x, 1.1, b.z + b.d / 2 + 0.02]}>
            <planeGeometry args={[1.3, 2.2]} />
            <meshStandardMaterial color="#5b3a22" />
          </mesh>
          <mesh position={[b.x + 2.8, 2.6, b.z + b.d / 2 + 0.02]}>
            <planeGeometry args={[1.6, 1.2]} />
            <meshStandardMaterial color={damaged ? '#8a6a45' : '#a9c7d8'} />
          </mesh>
        </>
      )}
      {b.kind === 'ministry' && (
        <mesh position={[b.x, b.h + 0.4, b.z]} castShadow>
          <boxGeometry args={[b.w + 0.6, 0.8, b.d + 0.6]} />
          <meshStandardMaterial color={damaged ? '#9a9284' : '#bfb9ab'} />
        </mesh>
      )}
      {b.kind === 'warehouse' && (
        <mesh position={[b.x, b.h + 0.6, b.z]} rotation={[0, 0, 0.05]}>
          <boxGeometry args={[b.w + 0.4, 0.5, b.d + 0.4]} />
          <meshStandardMaterial color={damaged ? '#6b4b36' : '#8e8a84'} />
        </mesh>
      )}
      {damaged && <Decay b={b} />}
      {sign && signPos && b.kind === 'ministry' && (
        <mesh position={[2 * b.x - signPos.p[0], signPos.p[1], signPos.p[2]]} rotation={[0, -signPos.r, 0]}>
          <planeGeometry args={[Math.min(b.d, 12) - 0.6, 2.2]} />
          <meshStandardMaterial map={sign} emissive="#ffffff" emissiveMap={sign} emissiveIntensity={0.25} />
        </mesh>
      )}
      {sign && signPos && (
        <mesh position={signPos.p} rotation={[0, signPos.r, 0]}>
          <planeGeometry args={[b.kind === 'ministry' ? Math.min(b.d, 12) - 0.6 : Math.min(b.w, 20), b.kind === 'ministry' ? 2.2 : 1.8]} />
          <meshStandardMaterial map={sign} emissive="#ffffff" emissiveMap={sign} emissiveIntensity={0.25} />
        </mesh>
      )}
    </group>
  );
}

type Face = 'x+' | 'x-' | 'z+' | 'z-';
/** Posição/rotação/largura de uma face do prédio (para decalques coplanares). */
function faceFrame(b: Bld, f: Face, off: number) {
  switch (f) {
    case 'x+':
      return { p: [b.x + b.w / 2 + off, b.z] as const, r: Math.PI / 2, w: b.d, ax: 'z' as const, s: 1 };
    case 'x-':
      return { p: [b.x - b.w / 2 - off, b.z] as const, r: -Math.PI / 2, w: b.d, ax: 'z' as const, s: -1 };
    case 'z+':
      return { p: [b.x, b.z + b.d / 2 + off] as const, r: 0, w: b.w, ax: 'x' as const, s: 1 };
    default:
      return { p: [b.x, b.z - b.d / 2 - off] as const, r: Math.PI, w: b.w, ax: 'x' as const, s: -1 };
  }
}

const OBRAS = [
  { nome: 'REFORMA DO EDIFÍCIO SEDE', valor: 'R$ 87.400.000,00', inicio: '03/2014', previsto: '12/2016' },
  { nome: 'MODERNIZAÇÃO DA FACHADA', valor: 'R$ 41.900.000,00', inicio: '08/2015', previsto: '08/2017' },
  { nome: 'ADEQUAÇÃO À ACESSIBILIDADE', valor: 'R$ 23.150.000,00', inicio: '01/2013', previsto: '01/2014' },
  { nome: 'RETROFIT SUSTENTÁVEL', valor: 'R$ 112.000.000,00', inicio: '05/2016', previsto: '05/2019' },
];

/** Uma face tem um painel publicitário? (para não cobrir o anúncio com tela) */
function faceHasAd(b: Bld, f: Face) {
  const fr = faceFrame(b, f, 0);
  return AD_SLOTS.some((s) => s.kind === 'empena' && Math.abs(s.pos[0] - fr.p[0]) < 1 && Math.abs(s.pos[2] - fr.p[1]) < 1);
}

/** Obra parada: tapume, tela de proteção, andaime, placa oficial, guindaste e ferramentas largadas — sem ninguém trabalhando. */
function Decay({ b }: { b: Bld }) {
  const variant = useMemo(() => [...b.id].reduce((a, ch) => a + ch.charCodeAt(0), 0), [b.id]);
  const faces: Face[] = ['x+', 'x-', 'z+', 'z-'];
  const main: Face = (b.face as Face) ?? 'z+';
  const big = b.kind === 'ministry' || b.kind === 'office' || b.kind === 'generic';
  const tall = big && b.h >= 15;
  const obra = OBRAS[variant % OBRAS.length];
  const placa = useMemo(
    () =>
      textTexture('placa-obra', ['GOVERNO FICTÍCIO — OBRA PÚBLICA', obra.nome, `VALOR: ${obra.valor}`, `INÍCIO: ${obra.inicio} · PREVISÃO: ${obra.previsto}`, 'SITUAÇÃO: PARALISADA'], {
        w: 768,
        h: 480,
        bg: '#f4f1e8',
        fg: '#1f3b2c',
        border: '#1f9d55',
      }),
    [obra],
  );
  const netMats = useMemo(() => {
    const m = new Map<number, THREE.MeshStandardMaterial>();
    return (w: number, h: number) => {
      const k = Math.round(w) * 1000 + Math.round(h);
      if (!m.has(k)) {
        const t = netTexture().clone();
        t.repeat.set(w / 1.2, h / 1.2);
        t.needsUpdate = true;
        m.set(k, new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 1 }));
      }
      return m.get(k)!;
    };
  }, []);
  const hoardMat = useMemo(() => {
    const m = new Map<number, THREE.MeshStandardMaterial>();
    return (w: number) => {
      const k = Math.max(1, Math.round(w / 6));
      if (!m.has(k)) {
        const t = hoardingTexture().clone();
        t.repeat.set(k, 1);
        t.needsUpdate = true;
        m.set(k, new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }));
      }
      return m.get(k)!;
    };
  }, []);
  const netTop = b.kind === 'ministry' ? b.h - 5 : b.h * 0.82;
  const mainF = faceFrame(b, main, 1.4);
  return (
    <group>
      {faces.map((f, i) => {
        const fr = faceFrame(b, f, 0.04);
        return (
          <mesh key={f} position={[fr.p[0], b.h / 2, fr.p[1]]} rotation={[0, fr.r, 0]}>
            <planeGeometry args={[fr.w, b.h]} />
            <meshStandardMaterial map={decayTexture(variant + i)} transparent depthWrite={false} roughness={1} polygonOffset polygonOffsetFactor={-2} />
          </mesh>
        );
      })}

      {/* tela de proteção e andaime em volta do prédio */}
      {tall &&
        faces.map((f) => {
          if (faceHasAd(b, f)) return null;
          const fr = faceFrame(b, f, 0.9);
          const w = fr.w + 1.8;
          const h = netTop - 2.6;
          return (
            <group key={`net${f}`} position={[fr.p[0], 0, fr.p[1]]} rotation={[0, fr.r, 0]}>
              <mesh position={[0, 2.6 + h / 2, 0.08]} material={netMats(w, h)}>
                <planeGeometry args={[w, h]} />
              </mesh>
              {Array.from({ length: Math.max(2, Math.round(w / 4)) + 1 }).map((_, k, arr) => (
                <mesh key={k} position={[-w / 2 + (k * w) / (arr.length - 1), netTop / 2, -0.15]}>
                  <boxGeometry args={[0.1, netTop, 0.1]} />
                  <meshStandardMaterial color="#8d939a" />
                </mesh>
              ))}
              {Array.from({ length: Math.floor(netTop / 3) }).map((_, k) => (
                <mesh key={`h${k}`} position={[0, 3 + k * 3, -0.15]}>
                  <boxGeometry args={[w, 0.08, 0.08]} />
                  <meshStandardMaterial color="#8d939a" />
                </mesh>
              ))}
            </group>
          );
        })}

      {/* lona azul na fachada principal */}
      {tall && !faceHasAd(b, main) && (
        <group position={[faceFrame(b, main, 1.05).p[0], 0, faceFrame(b, main, 1.05).p[1]]} rotation={[0, mainF.r, 0]}>
          <mesh position={[-mainF.w * 0.2, Math.min(netTop - 3, b.h * 0.47), 0.05]} rotation={[0.04, 0, 0]}>
            <planeGeometry args={[mainF.w * 0.45, Math.min(b.h * 0.3, 7)]} />
            <meshStandardMaterial map={tarpTexture()} side={THREE.DoubleSide} roughness={0.8} />
          </mesh>
        </group>
      )}

      {/* tapume em volta, com portão fechado por corrente na frente */}
      {faces.map((f) => {
        const fr = faceFrame(b, f, 1.4);
        const w = fr.w + 2.8;
        const isMain = f === main;
        return (
          <group key={`tap${f}`} position={[fr.p[0], 0, fr.p[1]]} rotation={[0, fr.r, 0]}>
            {(isMain ? [[-w / 2 + (w / 2 - 2) / 2, w / 2 - 2], [w / 2 - (w / 2 - 2) / 2, w / 2 - 2]] : [[0, w]]).map(([x, ww], k) => (
              <mesh key={k} position={[x, 1.2, 0]} castShadow material={hoardMat(ww)}>
                <boxGeometry args={[ww, 2.4, 0.08]} />
              </mesh>
            ))}
            {isMain && (
              <>
                {/* portão de tela fechado com corrente e cadeado */}
                <mesh position={[0, 1.15, 0]} material={netMats(4, 2.3)}>
                  <planeGeometry args={[4, 2.3]} />
                </mesh>
                {[-2, 2].map((x) => (
                  <mesh key={x} position={[x, 1.25, 0]}>
                    <boxGeometry args={[0.12, 2.5, 0.12]} />
                    <meshStandardMaterial color="#6b7076" />
                  </mesh>
                ))}
                <mesh position={[0, 1.2, 0.06]} rotation={[0, 0, Math.PI / 2]}>
                  <torusGeometry args={[0.12, 0.03, 6, 12]} />
                  <meshStandardMaterial color="#8a6d3b" />
                </mesh>
                <mesh position={[0, 1.05, 0.08]}>
                  <boxGeometry args={[0.14, 0.18, 0.06]} />
                  <meshStandardMaterial color="#c9a227" />
                </mesh>
                <mesh position={[0, 1.6, 0.07]}>
                  <planeGeometry args={[1.8, 0.5]} />
                  <meshStandardMaterial map={textTexture('aviso-obra', ['OBRA PARALISADA', 'aguardando aditivo'], { w: 512, h: 140, bg: '#f2c230', fg: '#111', border: '#111' })} />
                </mesh>
                {/* pichação no tapume */}
                <mesh position={[-w / 4, 1.25, 0.06]}>
                  <planeGeometry args={[Math.min(4.5, w / 2 - 2.6), Math.min(4.5, w / 2 - 2.6) / 4]} />
                  <meshStandardMaterial map={graffitiTexture(variant)} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-2} />
                </mesh>
                {/* placa oficial da obra */}
                <group position={[w / 4, 0, 0.6]}>
                  <mesh position={[0, 3.6, 0]} castShadow>
                    <boxGeometry args={[3.3, 2.1, 0.08]} />
                    <meshStandardMaterial color="#e9e5da" />
                  </mesh>
                  <mesh position={[0, 3.6, 0.045]}>
                    <planeGeometry args={[3.2, 2]} />
                    <meshStandardMaterial map={placa} />
                  </mesh>
                  {[-1.4, 1.4].map((x) => (
                    <mesh key={x} position={[x, 1.3, -0.05]}>
                      <boxGeometry args={[0.1, 2.6, 0.1]} />
                      <meshStandardMaterial color="#7a5a3a" />
                    </mesh>
                  ))}
                </group>
                {/* cones, betoneira parada, carrinho de mão e capacete largado */}
                {[-3.2, -2.4, 2.6].map((x, k) => (
                  <group key={k} position={[x, 0, 1.6 + (k % 2) * 0.4]}>
                    <mesh position={[0, 0.35, 0]}>
                      <coneGeometry args={[0.22, 0.7, 10]} />
                      <meshStandardMaterial color="#f97316" />
                    </mesh>
                    <mesh position={[0, 0.4, 0]}>
                      <cylinderGeometry args={[0.135, 0.15, 0.1, 10]} />
                      <meshStandardMaterial color="#f5f5f5" />
                    </mesh>
                  </group>
                ))}
                {big && (
                  <group position={[w / 2 + 1.6, 0, 1.8]} rotation={[0, 0.5, 0]}>
                    <mesh position={[0, 1.05, 0]} rotation={[0, 0, 0.5]} castShadow>
                      <cylinderGeometry args={[0.45, 0.65, 1.3, 12]} />
                      <meshStandardMaterial color="#d97706" />
                    </mesh>
                    <mesh position={[0, 0.45, 0]}>
                      <boxGeometry args={[1.4, 0.15, 0.9]} />
                      <meshStandardMaterial color="#5b6168" />
                    </mesh>
                    {[-0.5, 0.5].map((z) => (
                      <mesh key={z} position={[-0.3, 0.25, z]} rotation={[Math.PI / 2, 0, 0]}>
                        <cylinderGeometry args={[0.25, 0.25, 0.12, 10]} />
                        <meshStandardMaterial color="#1f1f1f" />
                      </mesh>
                    ))}
                  </group>
                )}
                <group position={[-w / 2 - 1.2, 0, 1.4]} rotation={[0, -0.7, 0.12]}>
                  <mesh position={[0, 0.45, 0]}>
                    <boxGeometry args={[0.6, 0.3, 0.9]} />
                    <meshStandardMaterial color="#4d7c4a" />
                  </mesh>
                  <mesh position={[0, 0.25, 0.5]} rotation={[0, 0, Math.PI / 2]}>
                    <cylinderGeometry args={[0.2, 0.2, 0.08, 10]} />
                    <meshStandardMaterial color="#1f1f1f" />
                  </mesh>
                </group>
                <mesh position={[1.2, 0.12, 1.3]} rotation={[0.3, 0, 0.2]}>
                  <sphereGeometry args={[0.18, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
                  <meshStandardMaterial color="#facc15" side={THREE.DoubleSide} />
                </mesh>
              </>
            )}
          </group>
        );
      })}

      {/* guindaste parado nos prédios mais altos */}
      {big && b.h >= 24 && (
        <group position={[faceFrame(b, faces[(variant + 1) % 4], 4).p[0], 0, faceFrame(b, faces[(variant + 1) % 4], 4).p[1]]} rotation={[0, (variant % 7) * 0.6, 0]}>
          <mesh position={[0, (b.h + 10) / 2, 0]}>
            <boxGeometry args={[1, b.h + 10, 1]} />
            <meshStandardMaterial color="#c2410c" roughness={0.8} />
          </mesh>
          <mesh position={[5, b.h + 10.4, 0]}>
            <boxGeometry args={[22, 0.8, 0.8]} />
            <meshStandardMaterial color="#c2410c" roughness={0.8} />
          </mesh>
          <mesh position={[-4.2, b.h + 9.4, 0]}>
            <boxGeometry args={[2.2, 1.6, 1.4]} />
            <meshStandardMaterial color="#6b7280" />
          </mesh>
          <mesh position={[0.9, b.h + 11.6, 0]} rotation={[0, 0, 0.25]}>
            <boxGeometry args={[0.5, 2.6, 0.5]} />
            <meshStandardMaterial color="#c2410c" />
          </mesh>
          {/* cabo e gancho parados */}
          <mesh position={[13, b.h + 5, 0]}>
            <cylinderGeometry args={[0.03, 0.03, 10.6, 4]} />
            <meshStandardMaterial color="#222" />
          </mesh>
          <mesh position={[13, b.h - 0.4, 0]}>
            <boxGeometry args={[0.5, 0.6, 0.3]} />
            <meshStandardMaterial color="#f2c230" />
          </mesh>
        </group>
      )}

      {/* entulho */}
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[b.x - b.w / 2 - 2.2 + (i % 2) * 1.2, 0.3, b.z + (i - 1) * 1.6]} rotation={[0, i * 0.7, 0]} castShadow>
          <boxGeometry args={[1.1, 0.6, 0.9]} />
          <meshStandardMaterial color={i === 1 ? '#b8afa3' : '#9c9389'} />
        </mesh>
      ))}
    </group>
  );
}

function splitLabel(l: string): string[] {
  const words = l.split(' ');
  const half = Math.ceil(l.length / 2);
  let a = '';
  const rest: string[] = [];
  for (const w of words) {
    if (a.length < half && rest.length === 0) a += (a ? ' ' : '') + w;
    else rest.push(w);
  }
  return [a, rest.join(' ')];
}

function Buildings() {
  const h = useHealth();
  return (
    <>
      {BUILDINGS.map((b) => (
        <BuildingMesh key={b.id} b={b} h={h} />
      ))}
    </>
  );
}

function Trees() {
  const pts = useMemo(() => {
    const a: [number, number, number][] = [];
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let z = -100; z <= 88; z += 14) {
      a.push([-17, z, 0.9 + rnd() * 0.4]);
      a.push([17, z, 0.9 + rnd() * 0.4]);
    }
    for (let i = 0; i < 70; i++) {
      const x = -200 + rnd() * 400;
      const z = -200 + rnd() * 400;
      // evita ruas e prédios (aproximado)
      if (Math.abs(z + 138) < 9 || Math.abs(z - 5) < 9 || Math.abs(z - 95) < 9 || Math.abs(x + 110) < 9 || Math.abs(x - 110) < 9) continue;
      if (Math.abs(x) < 60 && z < 100 && z > -180) continue;
      if (x > 60 && x < 100 && z < 100) continue;
      if (x > 135 && x < 190 && z > 15 && z < 65) continue;
      // base aérea: pátio, pista e saída do carro oficial livres
      if (x > 112 && z < -143) continue;
      a.push([x, z, 0.8 + rnd() * 0.7]);
    }
    return a;
  }, []);
  useStaticObstacles(pts.map(([x, z, sc]) => [x, z, 0.3 * sc]));
  const trunk = useRef<THREE.InstancedMesh>(null);
  const crown = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = new THREE.Object3D();
    pts.forEach(([x, z, s], i) => {
      m.position.set(x, 1.2 * s, z);
      m.scale.set(s, s, s);
      m.updateMatrix();
      trunk.current!.setMatrixAt(i, m.matrix);
      m.position.set(x, 3.4 * s, z);
      m.updateMatrix();
      crown.current!.setMatrixAt(i, m.matrix);
    });
    trunk.current!.instanceMatrix.needsUpdate = true;
    crown.current!.instanceMatrix.needsUpdate = true;
  }, [pts]);
  const h = useHealth();
  return (
    <>
      <instancedMesh ref={trunk} args={[undefined, undefined, pts.length]} castShadow>
        <cylinderGeometry args={[0.18, 0.25, 2.4, 6]} />
        <meshStandardMaterial color="#6b4a2f" />
      </instancedMesh>
      <instancedMesh ref={crown} args={[undefined, undefined, pts.length]} castShadow>
        <icosahedronGeometry args={[1.9, 0]} />
        <meshStandardMaterial color={mix('#7d7a3c', '#3f8a3a', h)} flatShading />
      </instancedMesh>
    </>
  );
}

/** Postes de iluminação ao longo das calçadas (instanciados). */
function StreetLamps() {
  const pts = useMemo(() => {
    const a: { x: number; z: number; r: number }[] = [];
    const free = (x: number, z: number) => !COLLIDERS.some((b) => x > b.minX - 1.2 && x < b.maxX + 1.2 && z > b.minZ - 1.2 && z < b.maxZ + 1.2);
    for (const r of ROADS) {
      const horiz = r.z1 === r.z2;
      const len = Math.hypot(r.x2 - r.x1, r.z2 - r.z1);
      for (let d = 12; d < len; d += 26) {
        for (const side of [-1, 1]) {
          const t = d / len;
          const x = r.x1 + (r.x2 - r.x1) * t + (horiz ? 0 : side * (r.w / 2 + 1.3));
          const z = r.z1 + (r.z2 - r.z1) * t + (horiz ? side * (r.w / 2 + 1.3) : 0);
          // evita cruzamentos
          const nearCross = ROADS.some((o) => o !== r && (o.z1 === o.z2) !== horiz && (horiz ? Math.abs(x - o.x1) < 9 : Math.abs(z - o.z1) < 9));
          if (!nearCross && free(x, z)) a.push({ x, z, r: horiz ? (side > 0 ? Math.PI : 0) : side > 0 ? -Math.PI / 2 : Math.PI / 2 });
        }
      }
    }
    return a;
  }, []);
  useStaticObstacles(pts.map((p) => [p.x, p.z, 0.18]));
  const pole = useRef<THREE.InstancedMesh>(null);
  const arm = useRef<THREE.InstancedMesh>(null);
  const head = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = new THREE.Object3D();
    pts.forEach((p, i) => {
      m.rotation.set(0, p.r, 0);
      m.position.set(p.x, 3, p.z);
      m.updateMatrix();
      pole.current!.setMatrixAt(i, m.matrix);
      const fx = Math.sin(p.r), fz = Math.cos(p.r);
      m.position.set(p.x + fx * 0.9, 6, p.z + fz * 0.9);
      m.updateMatrix();
      arm.current!.setMatrixAt(i, m.matrix);
      m.position.set(p.x + fx * 1.7, 5.85, p.z + fz * 1.7);
      m.updateMatrix();
      head.current!.setMatrixAt(i, m.matrix);
    });
    [pole, arm, head].forEach((r) => (r.current!.instanceMatrix.needsUpdate = true));
  }, [pts]);
  const h = useHealth();
  return (
    <>
      <instancedMesh ref={pole} args={[undefined, undefined, pts.length]} castShadow>
        <cylinderGeometry args={[0.09, 0.13, 6, 6]} />
        <meshStandardMaterial color="#4a4f55" metalness={0.5} roughness={0.5} />
      </instancedMesh>
      <instancedMesh ref={arm} args={[undefined, undefined, pts.length]}>
        <boxGeometry args={[0.1, 0.1, 1.8]} />
        <meshStandardMaterial color="#4a4f55" />
      </instancedMesh>
      <instancedMesh ref={head} args={[undefined, undefined, pts.length]}>
        <boxGeometry args={[0.5, 0.18, 0.8]} />
        <meshStandardMaterial color="#fff5d6" emissive="#ffe7a0" emissiveIntensity={0.3 + h * 0.9} />
      </instancedMesh>
    </>
  );
}

/** Meio-fio branco nas bordas das ruas. */
function Curbs() {
  return (
    <>
      {ROADS.map((r, i) => {
        const horiz = r.z1 === r.z2;
        const len = Math.hypot(r.x2 - r.x1, r.z2 - r.z1) + r.w;
        const cx = (r.x1 + r.x2) / 2;
        const cz = (r.z1 + r.z2) / 2;
        return [-1, 1].map((side) => (
          <mesh key={`${i}${side}`} position={[cx + (horiz ? 0 : side * (r.w / 2 + 0.1)), 0.06, cz + (horiz ? side * (r.w / 2 + 0.1) : 0)]} receiveShadow>
            <boxGeometry args={horiz ? [len, 0.12, 0.25] : [0.25, 0.12, len]} />
            <meshStandardMaterial color="#d8d4c8" />
          </mesh>
        ));
      })}
    </>
  );
}

export function City() {
  return (
    <group>
      <Ground />
      <Roads />
      <Curbs />
      <StreetLamps />
      <Buildings />
      <Trees />
    </group>
  );
}
