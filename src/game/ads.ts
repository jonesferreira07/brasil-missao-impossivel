// ============================================================================
// ESPAÇOS PUBLICITÁRIOS DO JOGO
// Para vender um espaço, preencha o campo `sponsor` do slot desejado:
//   sponsor: {
//     name: 'Padaria do Zé',                // aparece no aviso ao se aproximar
//     url: 'https://padariadoze.com.br',    // link aberto pelo botão "Visitar"
//     image: 'ads/padaria.jpg',             // opcional: arte em public/ads/ (proporção do slot)
//     lines: ['PADARIA DO ZÉ', 'Pão quente às 6h'], // usado se não houver imagem
//     bg: '#ffffff', fg: '#111111',          // cores do anúncio em texto
//   }
// Proporções das artes: outdoor 5:2 (ex.: 1500×600) · empena 3:4 (ex.: 900×1200).
// ============================================================================
import { SITE } from './config';

export interface Sponsor {
  name: string;
  url?: string;
  image?: string;
  lines?: string[];
  bg?: string;
  fg?: string;
  blurb?: string;
}
export interface AdSlot {
  id: string;
  /** Número exibido no próprio espaço ("ESPAÇO 03"), para o anunciante escolher. */
  num: number;
  kind: 'outdoor' | 'empena';
  /** Local onde fica a peça; para empenas, o centro da face no chão. */
  pos: [number, number, number];
  rot: number;
  /** Largura × altura em metros (empena) */
  size?: [number, number];
  /** Onde se aproximar para interagir (x, z) */
  where: string;
  sponsor?: Sponsor;
}

/** Contato comercial exibido nos espaços livres. */
export const ADS_CONTACT = {
  url: SITE.url,
  label: SITE.label,
  headline: 'SEU ANÚNCIO AQUI',
  sub: `Anuncie no jogo · ${SITE.label}`,
};

export const AD_SLOTS: AdSlot[] = [
  // Outdoors (10 × 4 m, sobre postes)
  { id: 'o1', num: 1, kind: 'outdoor', pos: [160, 0, -132], rot: Math.PI, where: 'Saída da Base Aérea' },
  { id: 'o2', num: 2, kind: 'outdoor', pos: [70, 0, 11], rot: Math.PI, where: 'Avenida Central (leste)' },
  { id: 'o3', num: 3, kind: 'outdoor', pos: [-70, 0, -1], rot: 0, where: 'Avenida Central (oeste)' },
  { id: 'o4', num: 4, kind: 'outdoor', pos: [116, 0, 40], rot: -Math.PI / 2, where: 'Via Leste' },
  { id: 'o5', num: 5, kind: 'outdoor', pos: [-116, 0, 20], rot: Math.PI / 2, where: 'Via Oeste' },
  { id: 'o6', num: 6, kind: 'outdoor', pos: [0, 0, 101], rot: Math.PI, where: 'Avenida Sul' },
  // Empenas (painéis gigantes na lateral de prédios)
  { id: 'e1', num: 7, kind: 'empena', pos: [89.06, 0, -20], rot: Math.PI / 2, size: [12, 15], where: 'Torre da Via Leste' },
  { id: 'e2', num: 8, kind: 'empena', pos: [138.94, 0, -60], rot: -Math.PI / 2, size: [16, 21], where: 'Torre Empresarial' },
  { id: 'e3', num: 9, kind: 'empena', pos: [-89.06, 0, 40], rot: -Math.PI / 2, size: [13, 17], where: 'Torre da Via Oeste' },
  { id: 'e4', num: 10, kind: 'empena', pos: [89.06, 0, 40], rot: Math.PI / 2, size: [12, 14], where: 'Edifício Avenida' },
];
