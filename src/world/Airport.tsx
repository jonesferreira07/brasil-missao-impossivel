import { useFrame, useThree } from '@react-three/fiber';
import { forwardRef, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { runtime } from '../game/runtime';
import { useGame } from '../game/store';
import { Sign } from './Landmarks';
import { AIRPORT } from './layout';
import { Person, SimplePerson, type AnimState } from './Person';
import { useStaticObstacles } from './useObstacles';

// ------------------------------------------------------------ Avião presidencial (fictício)
/** Escada com degraus e corrimãos. Topo junto à porta (x local ≈ 2,2; y ≈ 2,35), base no chão (x ≈ 6,2). */
function Stairs() {
  const steps = 10;
  const x0 = 2.25,
    x1 = 6.2,
    y0 = 2.35;
  const len = Math.hypot(x1 - x0, y0);
  const ang = Math.atan2(y0, x1 - x0);
  return (
    <group>
      {Array.from({ length: steps }).map((_, i) => {
        const k = (i + 0.5) / steps;
        return (
          <mesh key={i} position={[x0 + (x1 - x0) * k, y0 * (1 - k) - 0.06, 0]} castShadow receiveShadow>
            <boxGeometry args={[(x1 - x0) / steps + 0.05, 0.1, 1.3]} />
            <meshStandardMaterial color="#d8d8d8" metalness={0.4} roughness={0.5} />
          </mesh>
        );
      })}
      {[-0.68, 0.68].map((z) => (
        <group key={z}>
          {/* longarina */}
          <mesh position={[(x0 + x1) / 2, y0 / 2 - 0.15, z]} rotation={[0, 0, -ang]}>
            <boxGeometry args={[len, 0.25, 0.08]} />
            <meshStandardMaterial color="#9aa3ad" metalness={0.6} />
          </mesh>
          {/* corrimão */}
          <mesh position={[(x0 + x1) / 2, y0 / 2 + 0.85, z]} rotation={[0, 0, -ang]}>
            <boxGeometry args={[len, 0.06, 0.06]} />
            <meshStandardMaterial color="#c9a227" metalness={0.7} />
          </mesh>
          {[0.1, 0.5, 0.9].map((k) => (
            <mesh key={k} position={[x0 + (x1 - x0) * k, y0 * (1 - k) + 0.42, z]}>
              <boxGeometry args={[0.05, 0.85, 0.05]} />
              <meshStandardMaterial color="#9aa3ad" />
            </mesh>
          ))}
        </group>
      ))}
      {/* plataforma do topo e caminhão da escada */}
      <mesh position={[x0 - 0.2, y0 - 0.06, 0]}>
        <boxGeometry args={[0.9, 0.1, 1.4]} />
        <meshStandardMaterial color="#cfcfcf" />
      </mesh>
      <mesh position={[x1 - 0.4, 0.35, 1.3]} castShadow>
        <boxGeometry args={[2.4, 0.7, 0.9]} />
        <meshStandardMaterial color="#2f6db5" />
      </mesh>
    </group>
  );
}

// ---- Geometria do avião: fuselagem por perfil (torno), asas/deriva extrudadas
type Prof = [number, number][]; // [z, raio]
const FUS: Prof = [
  [-19.3, 0], [-19.2, 0.3], [-18.6, 0.55], [-17.5, 0.85], [-16, 1.2], [-14.5, 1.55], [-13, 1.82], [-11.5, 1.97], [-10.5, 2],
  [10.5, 2], [11.8, 1.95], [12.8, 1.82], [13.7, 1.6], [14.5, 1.25], [15.1, 0.85], [15.5, 0.45], [15.68, 0],
];
function fusR(z: number) {
  if (z <= FUS[0][0]) return 0;
  for (let i = 1; i < FUS.length; i++) {
    const [z1, r1] = FUS[i];
    const [z0, r0] = FUS[i - 1];
    if (z <= z1) return r0 + ((r1 - r0) * (z - z0)) / (z1 - z0 || 1);
  }
  return 0;
}
/** Cauda levemente erguida: desloca o eixo da fuselagem para cima atrás de z = −10. */
function rise(z: number) {
  const t = Math.max(0, Math.min(1, (-10 - z) / 9));
  return 0.9 * Math.pow(t, 1.6);
}
function bend(g: THREE.BufferGeometry) {
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + rise(p.getZ(i)));
  p.needsUpdate = true;
  g.computeVertexNormals();
  return g;
}
/** Casca da fuselagem entre z0 e z1, num setor angular (phi) — usada para pintura, janelas e porta. */
function shell(z0: number, z1: number, n: number, off = 0, phiStart = 0, phiLen = Math.PI * 2, segs = 40, uniform = false) {
  const pts: THREE.Vector2[] = [];
  const zs = uniform ? Array.from({ length: n + 1 }, (_, i) => z0 + ((z1 - z0) * i) / n) : [z0, ...FUS.map((p) => p[0]).filter((z) => z > z0 && z < z1), z1];
  for (const z of zs) pts.push(new THREE.Vector2(Math.max(0.001, fusR(z) + off), z));
  const g = new THREE.LatheGeometry(pts, segs, phiStart, phiLen);
  g.rotateX(Math.PI / 2);
  return bend(g);
}
/** Ângulo phi (da casca) para um ponto do lado ±x a uma altura h acima do eixo. */
const phiAt = (h: number, side: 1 | -1, r = 2) => (side > 0 ? Math.acos(-h / r) : Math.PI * 2 - Math.acos(-h / r));
function extrude(pts: [number, number][], depth: number, bevel = 0.05) {
  const s = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 4 });
}
/** Superfície no plano (envergadura s, corda z), com espessura para baixo. */
function surface(pts: [number, number][], t: number) {
  const g = extrude(pts, t, 0.05);
  g.rotateX(Math.PI / 2);
  return g;
}
/** Superfície vertical no plano (z, altura), centrada em x = 0. */
function vertical(pts: [number, number][], t: number) {
  const g = extrude(pts, t, 0.05);
  g.rotateY(-Math.PI / 2);
  g.translate(t / 2, 0, 0);
  return g;
}
function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function rrect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

const WING: [number, number][] = [[1.4, 3.6], [13.2, -2.5], [13.2, -3.8], [6, -2.4], [1.4, -2.4]];
const STAB: [number, number][] = [[0.3, -14.4], [6.3, -17.5], [6.3, -18.6], [0.3, -17.9]];
const FIN: [number, number][] = [[-12.3, 0], [-19.0, 0], [-19.7, 5.6], [-17.7, 5.6]];
const WINGLET: [number, number][] = [[-2.5, 0], [-3.8, 0], [-4.4, 1.5], [-3.8, 1.5]];

let partsCache: ReturnType<typeof buildParts> | null = null;
function usePlaneParts() {
  return (partsCache ??= buildParts());
}
function buildParts() {
  return (() => {
    const winTex = canvasTex(64, 64, (g) => {
      g.clearRect(0, 0, 64, 64);
      g.fillStyle = '#16212d';
      rrect(g, 12, 18, 40, 28, 12);
      g.fill();
    });
    winTex.wrapT = THREE.RepeatWrapping;
    const shieldTex = canvasTex(256, 32, (g) => {
      g.fillStyle = '#121c27';
      g.fillRect(0, 0, 256, 32);
      g.fillStyle = '#f4f4f2';
      [0.2, 0.4, 0.6, 0.8].forEach((k) => g.fillRect(256 * k - 3, 0, 6, 32));
      g.fillRect(0, 0, 256, 5);
      g.fillRect(0, 27, 256, 5);
    });
    const nameTex = canvasTex(96, 1024, (g) => {
      g.clearRect(0, 0, 96, 1024);
      g.save();
      g.translate(48, 512);
      g.rotate(Math.PI / 2);
      g.fillStyle = '#1f2a44';
      g.font = '900 60px Arial Black, Arial, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('REPÚBLICA FICTÍCIA DO BRASIL', 0, 0, 980);
      g.restore();
    });
    const flagTex = canvasTex(140, 98, (g) => {
      g.fillStyle = '#1f9d55';
      g.fillRect(0, 0, 140, 98);
      g.fillStyle = '#f2c230';
      g.beginPath();
      g.moveTo(70, 10);
      g.lineTo(130, 49);
      g.lineTo(70, 88);
      g.lineTo(10, 49);
      g.fill();
      g.fillStyle = '#1d3d8f';
      g.beginPath();
      g.arc(70, 49, 21, 0, Math.PI * 2);
      g.fill();
    });
    const side = (h: number, H: number, s: 1 | -1) => [phiAt(h, s) - H / 2 / 2, H / 2] as const;
    const winPhiR = side(0.55, 0.34, 1);
    const winPhiL = side(0.55, 0.34, -1);
    const mkWin = (z0: number, z1: number, ph: readonly [number, number]) => {
      const g = shell(z0, z1, 8, 0.012, ph[0], ph[1], 3, true);
      const t = winTex.clone();
      t.repeat.set(1, Math.round((z1 - z0) / 0.92));
      t.needsUpdate = true;
      return { g, t };
    };
    return {
      body: shell(-19.3, 15.68, 0),
      stripes: [
        { g: shell(-17, 14.2, 0, 0.008, ...side(-0.35, 0.36, 1)), c: '#1f9d55' },
        { g: shell(-17, 14.2, 0, 0.008, ...side(-0.35, 0.36, -1)), c: '#1f9d55' },
        { g: shell(-16.5, 13.6, 0, 0.008, ...side(-0.68, 0.16, 1)), c: '#f2c230' },
        { g: shell(-16.5, 13.6, 0, 0.008, ...side(-0.68, 0.16, -1)), c: '#f2c230' },
      ],
      windows: [mkWin(-10.4, 7.5, winPhiR), mkWin(9.3, 11.1, winPhiR), mkWin(-10.4, 11.1, winPhiL)],
      shield: { g: shell(13.15, 14.35, 6, 0.012, Math.PI - 0.95, 1.9, 16, true), t: shieldTex },
      name: { g: shell(-6.5, 4.5, 10, 0.01, ...side(1.25, 0.5, 1), 4, true), t: nameTex },
      door: shell(7.95, 9.05, 4, 0.01, ...side(-0.05, 1.9, 1), 6, true),
      doorFrame: shell(7.85, 9.15, 4, 0.006, ...side(-0.05, 2.1, 1), 6, true),
      wingR: surface(WING, 0.32),
      wingL: surface(WING.map(([s, c]) => [-s, c]), 0.32),
      stabR: surface(STAB, 0.2),
      stabL: surface(STAB.map(([s, c]) => [-s, c]), 0.2),
      fin: vertical(FIN, 0.3),
      winglet: vertical(WINGLET, 0.14),
      nacelle: (() => {
        const pts = [[0.001, -2.35], [0.28, -2.25], [0.46, -1.8], [0.62, -1.6], [0.78, -0.6], [0.8, 0.8], [0.76, 1.6], [0.66, 1.78]].map(([r, z]) => new THREE.Vector2(r, z));
        const g = new THREE.LatheGeometry(pts, 24);
        g.rotateX(Math.PI / 2);
        return g;
      })(),
      flagTex,
    };
  })();
}

function Engine({ x }: { x: number }) {
  const parts = usePlaneParts();
  return (
    <group position={[x, -2.24, 1.8]}>
      <mesh geometry={parts.nacelle} castShadow>
        <meshStandardMaterial color="#b7bec6" metalness={0.55} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0, 1.7]}>
        <circleGeometry args={[0.67, 24]} />
        <meshStandardMaterial color="#1a1d21" />
      </mesh>
      <mesh position={[0, 0, 1.6]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.22, 0.5, 16]} />
        <meshStandardMaterial color="#d9dde1" metalness={0.6} />
      </mesh>
      {/* pilone */}
      <mesh position={[0, 0.95, 0.2]}>
        <boxGeometry args={[0.22, 0.7, 2.8]} />
        <meshStandardMaterial color="#e4e6e8" />
      </mesh>
    </group>
  );
}

function Gear({ x, z, wheelR, y0, pairs }: { x: number; z: number; wheelR: number; y0: number; pairs: number[] }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, (y0 + wheelR) / 2, 0]}>
        <cylinderGeometry args={[0.1, 0.1, y0 - wheelR, 8]} />
        <meshStandardMaterial color="#8b9198" metalness={0.6} />
      </mesh>
      {pairs.map((dz) =>
        [-0.3, 0.3].map((dx) => (
          <mesh key={`${dz}${dx}`} position={[dx, wheelR, dz]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[wheelR, wheelR, 0.32, 16]} />
            <meshStandardMaterial color="#141414" roughness={0.9} />
          </mesh>
        )),
      )}
    </group>
  );
}

/** Nariz aponta para +z local; lado direito (+x local) tem a porta. Piso da porta ≈ 2,2. */
const Plane = forwardRef<THREE.Group, { animate?: boolean }>(function Plane({ animate }, ref) {
  const livery = useMemo(() => new THREE.MeshStandardMaterial({ color: '#f4f4f2', metalness: 0.2, roughness: 0.35 }), []);
  const parts = usePlaneParts();
  const stairs = useRef<THREE.Group>(null);
  const doorMat = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(() => {
    const k = animate ? Math.max(0, Math.min(1, (runtime.introT - 11.2) / 1.4)) : 1;
    if (stairs.current) {
      stairs.current.visible = k > 0.01;
      stairs.current.position.x = (1 - k) * 4;
    }
    if (doorMat.current) doorMat.current.color.set(!animate || runtime.introT > 11.6 ? '#141414' : '#e6e6e3');
  });
  return (
    <group ref={ref}>
      <group position={[0, 3.2, 0]}>
        <mesh geometry={parts.body} material={livery} castShadow receiveShadow />
        {parts.stripes.map((s, i) => (
          <mesh key={i} geometry={s.g}>
            <meshStandardMaterial color={s.c} roughness={0.4} polygonOffset polygonOffsetFactor={-1} />
          </mesh>
        ))}
        {parts.windows.map((w, i) => (
          <mesh key={i} geometry={w.g}>
            <meshStandardMaterial map={w.t} transparent alphaTest={0.4} roughness={0.2} polygonOffset polygonOffsetFactor={-2} />
          </mesh>
        ))}
        <mesh geometry={parts.shield.g}>
          <meshStandardMaterial map={parts.shield.t} roughness={0.15} metalness={0.3} polygonOffset polygonOffsetFactor={-2} />
        </mesh>
        <mesh geometry={parts.name.g}>
          <meshStandardMaterial map={parts.name.t} transparent alphaTest={0.3} polygonOffset polygonOffsetFactor={-2} />
        </mesh>
        <mesh geometry={parts.doorFrame}>
          <meshStandardMaterial color="#b9bfc5" polygonOffset polygonOffsetFactor={-1} />
        </mesh>
        <mesh geometry={parts.door}>
          <meshStandardMaterial ref={doorMat} color="#141414" polygonOffset polygonOffsetFactor={-3} />
        </mesh>
        {/* carenagem da barriga (junção das asas) */}
        <mesh position={[0, -1.3, 0.3]} scale={[1.85, 0.72, 5.6]} material={livery}>
          <sphereGeometry args={[1, 20, 12]} />
        </mesh>
        {/* asas com diedro e winglets */}
        {([1, -1] as const).map((sx) => (
          <group key={sx} position={[0, -1.15, 0]} rotation={[0, 0, sx * 0.07]}>
            <mesh geometry={sx > 0 ? parts.wingR : parts.wingL} material={livery} castShadow receiveShadow />
            <mesh geometry={parts.winglet} position={[sx * 13.15, -0.1, 0]} rotation={[0, 0, -sx * 0.25]} material={livery} castShadow />
            <mesh position={[sx * 13.25, 0.05, -3.4]}>
              <sphereGeometry args={[0.08, 8, 6]} />
              <meshBasicMaterial color={sx > 0 ? '#22c55e' : '#ef4444'} />
            </mesh>
          </group>
        ))}
        <Engine x={5.25} />
        <Engine x={-5.25} />
        {/* empenagem */}
        <mesh geometry={parts.fin} position={[0, 1.1, 0]} material={livery} castShadow />
        {[1, -1].map((sx) => (
          <mesh key={sx} position={[sx * 0.245, 4.3, -17.3]} rotation={[0, sx * (Math.PI / 2), 0]}>
            <planeGeometry args={[2.4, 1.68]} />
            <meshStandardMaterial map={parts.flagTex} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
          </mesh>
        ))}
        {([1, -1] as const).map((sx) => (
          <group key={sx} position={[0, 0.55, 0]} rotation={[0, 0, sx * 0.1]}>
            <mesh geometry={sx > 0 ? parts.stabR : parts.stabL} material={livery} castShadow />
          </group>
        ))}
      </group>
      {/* trem de pouso */}
      <Gear x={0} z={12.2} wheelR={0.42} y0={1.45} pairs={[0]} />
      <Gear x={2.7} z={-0.8} wheelR={0.55} y0={2} pairs={[-0.55, 0.55]} />
      <Gear x={-2.7} z={-0.8} wheelR={0.55} y0={2} pairs={[-0.55, 0.55]} />
      {/* escada encostada na porta */}
      <group position={[0, 0, 8.5]}>
        <group ref={stairs}>
          <Stairs />
        </group>
      </group>
    </group>
  );
});

// ------------------------------------------------------------ Primeira-Dama (fictícia) com sacolas
function ShoppingBags() {
  const colors = ['#e63946', '#f4a261', '#2a9d8f', '#ff70a6', '#ffd166', '#8338ec', '#06d6a0'];
  return (
    <group>
      {colors.map((c, i) => (
        <mesh key={i} position={[(i % 2 ? 0.55 : -0.55) + (i > 3 ? (i % 2 ? 0.25 : -0.25) : 0), 0.75 - (i % 3) * 0.12, 0.05 + (i % 3) * 0.12]} castShadow>
          <boxGeometry args={[0.38, 0.5, 0.16]} />
          <meshStandardMaterial color={c} />
        </mesh>
      ))}
    </group>
  );
}

export const FirstLady = forwardRef<THREE.Group, { anim?: React.MutableRefObject<AnimState> }>(function FirstLady({ anim }, ref) {
  return (
    <group ref={ref}>
      <Person shirt="#c9184a" pants="#590d22" skin="#e8b98f" hair="#b08968" anim={anim} />
      {/* óculos escuros */}
      <mesh position={[0, 2.06, 0.23]}>
        <boxGeometry args={[0.36, 0.08, 0.02]} />
        <meshBasicMaterial color="#000" />
      </mesh>
      <ShoppingBags />
    </group>
  );
});

// ------------------------------------------------------------ Base aérea
export function Airport() {
  const screen = useGame((s) => s.screen);
  const { runwayX1, runwayX2, runwayZ, terminal } = AIRPORT;
  const marks = useMemo(() => Array.from({ length: 9 }, (_, i) => runwayX1 + 6 + i * 9.5), [runwayX1]);
  useStaticObstacles([
    [139, -164.2, 0.45],
    [134, -160, 0.4],
    [135.5, -159, 0.4],
    [133, -158.5, 0.4],
  ]);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(runwayX1 + runwayX2) / 2, 0.03, runwayZ]} receiveShadow renderOrder={-6}>
        <planeGeometry args={[runwayX2 - runwayX1, 16]} />
        <meshStandardMaterial color="#3a3c40" depthWrite={false} />
      </mesh>
      {marks.map((x) => (
        <mesh key={x} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.045, runwayZ]}>
          <planeGeometry args={[5, 0.5]} />
          <meshBasicMaterial color="#f1f1f1" />
        </mesh>
      ))}
      {/* pátio até a rua */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[140, 0.025, -155]} receiveShadow renderOrder={-7.5}>
        <planeGeometry args={[40, 30]} />
        <meshStandardMaterial color="#8b8b85" depthWrite={false} />
      </mesh>
      {/* tapete vermelho */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[141, 0.05, -166]}>
        <planeGeometry args={[1.6, 6]} />
        <meshStandardMaterial color="#b3001b" />
      </mesh>
      {/* terminal */}
      <mesh position={[terminal.x, 3, terminal.z]} castShadow receiveShadow>
        <boxGeometry args={[terminal.w, 6, terminal.d]} />
        <meshStandardMaterial color="#d9d4c7" />
      </mesh>
      <mesh position={[terminal.x, 2.4, terminal.z + terminal.d / 2 + 0.02]}>
        <planeGeometry args={[terminal.w - 2, 3]} />
        <meshStandardMaterial color="#4f6d7a" metalness={0.5} roughness={0.2} />
      </mesh>
      <Sign lines={['BASE AÉREA DE BRASÍLIA (FICTÍCIA)']} w={12} h={1} pos={[terminal.x, 5.3, terminal.z - terminal.d / 2 - 0.03]} rot={Math.PI} bg="#0d3b66" fg="#fff" emissive={0.3} res={[1024, 96]} />
      <Sign lines={['BEM-VINDO DE VOLTA, PRESIDENTE!', '47ª viagem internacional do ano']} w={6} h={1.4} pos={[134, 2.6, -162]} rot={Math.PI / 2} bg="#f2c230" fg="#0b1d2e" emissive={0.3} mount="posts" />
      {/* jornalistas */}
      {[
        [134, -160],
        [135.5, -159],
        [133, -158.5],
      ].map(([x, z], i) => (
        <group key={i}>
          <SimplePerson position={[x, 0, z]} rotation={Math.PI / 2 + 0.3} shirt={['#333', '#5c677d', '#7d8597'][i]} />
          <mesh position={[x + 0.4, 1.9, z + 0.15]}>
            <boxGeometry args={[0.35, 0.3, 0.5]} />
            <meshStandardMaterial color="#111" />
          </mesh>
        </group>
      ))}
      {screen !== 'intro' && (
        <>
          <group position={[AIRPORT.planeX, 0, AIRPORT.planeZ]} rotation={[0, -Math.PI / 2, 0]}>
            <Plane />
          </group>
          <group position={[139, 0, -164.2]} rotation={[0, 0.6, 0]}>
            <FirstLady />
          </group>
        </>
      )}
    </group>
  );
}

// ------------------------------------------------------------ Cena de abertura
export const INTRO_LENGTH = 26;
const LINES: [number, string, string][] = [
  [0, '', 'Ano 203X. O Brasil enfrenta a pior crise da sua história (fictícia).'],
  [4.5, '', 'Enquanto o país aperta o cinto, o Presidente volta de mais uma viagem à Europa — a 47ª do ano.'],
  [10, '', 'Base Aérea de Brasília. O pouso foi suave. A economia, nem tanto.'],
  [13.5, '', 'A Primeira-Dama desembarca com catorze sacolas de compras. Duty free, claro.'],
  [16.5, 'Primeira-Dama', '"Querido, Paris estava uma pechincha... perto do preço da picanha daqui."'],
  [19.5, 'Assessor, correndo', '"Presidente! A inflação disparou, a dívida subiu e... a picanha sumiu!"'],
  [23, 'Presidente', '"Sumiu? Então vamos procurar. Chamem o carro oficial."'],
];

const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.pow(1 - t, 3));
const seg = (t: number, a: number, b: number) => Math.max(0, Math.min(1, (t - a) / (b - a)));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const tmpPos = new THREE.Vector3();
const tmpLook = new THREE.Vector3();
const look = new THREE.Vector3();

export function IntroScene() {
  const screen = useGame((s) => s.screen);
  const { camera } = useThree();
  const plane = useRef<THREE.Group>(null);
  const pitch = useRef<THREE.Group>(null);
  const pres = useRef<THREE.Group>(null);
  const lady = useRef<THREE.Group>(null);
  const aide = useRef<THREE.Group>(null);
  const presAnim = useRef<AnimState>({ phase: 0, speed: 0 });
  const ladyAnim = useRef<AnimState>({ phase: 0, speed: 0 });
  const aideAnim = useRef<AnimState>({ phase: 0, speed: 0 });
  const lineIdx = useRef(-1);

  useFrame((_, dtRaw) => {
    if (useGame.getState().screen !== 'intro') return;
    const dt = Math.min(dtRaw, 0.05);
    runtime.introT += dt;
    const t = runtime.introT;
    // legendas
    let li = 0;
    for (let i = 0; i < LINES.length; i++) if (t >= LINES[i][0]) li = i;
    if (li !== lineIdx.current) {
      lineIdx.current = li;
      useGame.getState().set({ introLine: { speaker: LINES[li][1], text: LINES[li][2] } });
    }
    if (t >= INTRO_LENGTH) {
      useGame.getState().finishIntro();
      return;
    }
    // avião
    let px: number, py: number, pp: number;
    if (t < 6) {
      const k = t / 6;
      px = lerp(340, 200, k);
      py = 34 * Math.pow(1 - k, 1.6);
      pp = 0.05 + 0.08 * k;
    } else {
      const k = ease(seg(t, 6, 11.5));
      px = lerp(200, AIRPORT.planeX, k);
      py = 0;
      pp = Math.max(0, 0.13 * (1 - seg(t, 6, 7.2)));
    }
    if (plane.current) plane.current.position.set(px, py, AIRPORT.planeZ);
    if (pitch.current) pitch.current.rotation.x = -pp;
    // presidente: porta → escada → tapete
    const walk = (ref: React.RefObject<THREE.Group>, anim: React.MutableRefObject<AnimState>, t0: number) => {
      const g = ref.current;
      if (!g) return;
      g.visible = t > t0;
      const a = seg(t, t0, t0 + 2.4);
      const b = seg(t, t0 + 2.4, t0 + 4.6);
      if (a < 1) {
        g.position.set(141, lerp(2.35, 0.02, a), lerp(-172.75, -168.8, a));
      } else {
        g.position.set(141 + (ref === lady ? lerp(0, -2, b) : 0), 0, lerp(-168.8, ref === lady ? -164.2 : -163, b));
      }
      g.rotation.y = 0;
      anim.current.speed = t > t0 && b < 1 ? 1 : 0;
      anim.current.phase += dt * 8 * anim.current.speed;
    };
    walk(pres, presAnim, 13);
    walk(lady, ladyAnim, 14.4);
    // assessor correndo
    if (aide.current) {
      const k = seg(t, 18.6, 20.8);
      aide.current.visible = t > 18.6;
      aide.current.position.set(lerp(156, 142.3, k), 0, lerp(-152, -161.6, k));
      aide.current.rotation.y = Math.atan2(142.3 - 156, -161.6 + 152);
      aideAnim.current.speed = k > 0 && k < 1 ? 2 : 0;
      aideAnim.current.phase += dt * 13 * aideAnim.current.speed;
    }
    // câmera
    if (t < 6) {
      tmpPos.set(212, 3.5, -152);
      tmpLook.set(px, py + 3, AIRPORT.planeZ);
    } else if (t < 11.5) {
      tmpPos.set(170, 4, -156);
      tmpLook.set(px, 3, AIRPORT.planeZ);
    } else if (t < 18.5) {
      tmpPos.set(146.5, 3.4, -158.5);
      tmpLook.set(141, 2.2, -169);
    } else {
      tmpPos.set(146, 2.8, -156.5);
      tmpLook.set(141.5, 1.7, -163.5);
    }
    const k = 1 - Math.exp(-dt * (t < 6 ? 8 : 2.5));
    camera.position.lerp(tmpPos, k);
    look.lerp(tmpLook, k);
    camera.lookAt(look);
  });

  if (screen !== 'intro') return null;
  return (
    <group>
      <group ref={plane} position={[340, 34, AIRPORT.planeZ]}>
        <group rotation={[0, -Math.PI / 2, 0]}>
          <group ref={pitch}>
            <Plane animate />
          </group>
        </group>
      </group>
      <group ref={pres} visible={false}>
        <Person shirt="#1b2431" pants="#1b2431" sash tie="#8a1c2b" hair="#d4d4d4" skin="#d39a76" headScale={1.22} anim={presAnim} />
      </group>
      <group ref={lady} visible={false}>
        <FirstLady anim={ladyAnim} />
      </group>
      <group ref={aide} visible={false}>
        <Person shirt="#ffffff" pants="#2b2d42" tie="#1d3557" skin="#c68642" hair="#1b1b1b" anim={aideAnim} />
      </group>
    </group>
  );
}
