// Textures dessinées au canvas : aucune image à charger.
import { CanvasTexture, Color, SRGBColorSpace, RepeatWrapping } from 'three';
import { MAX_CARTES } from '../regles';

function toile(l: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = l;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function texture(c: HTMLCanvasElement, couleur = true): CanvasTexture {
  const t = new CanvasTexture(c);
  if (couleur) t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Suite pseudo-aléatoire fixe : le décor est le même à chaque visite. */
export function graine(x: number): () => number {
  return () => (x = (x * 16807) % 2147483647) / 2147483647;
}

// Le ciel des cartes va de la nuit (1) à l'aube (50).
const HAUT = ['#0d1a33', '#17335a', '#2f5876', '#5f8496', '#8fa9ab'];
const BAS = ['#1c3355', '#2f5a7d', '#6d93a3', '#d0ab8e', '#f1c98c'];

function degrade(couleurs: string[], t: number): string {
  const x = t * (couleurs.length - 1);
  const i = Math.min(couleurs.length - 2, Math.floor(x));
  return `#${new Color(couleurs[i]).lerp(new Color(couleurs[i + 1]), x - i).getHexString()}`;
}

const L = 440;
const H = 638;

function coins(x: CanvasRenderingContext2D, m: number, r: number): void {
  x.beginPath();
  x.roundRect(m, m, L - 2 * m, H - 2 * m, r);
}

const faces = new Map<number, CanvasTexture>();

export function faceDeCarte(n: number): CanvasTexture {
  const deja = faces.get(n);
  if (deja) return deja;
  const [c, x] = toile(L, H);
  const t = (n - 1) / (MAX_CARTES - 1);
  x.fillStyle = '#efece2';
  x.fillRect(0, 0, L, H);
  x.save();
  coins(x, 20, 26);
  x.clip();
  const ciel = x.createLinearGradient(0, 0, 0, H * 0.8);
  ciel.addColorStop(0, degrade(HAUT, t));
  ciel.addColorStop(1, degrade(BAS, t));
  x.fillStyle = ciel;
  x.fillRect(0, 0, L, H);
  const alea = graine(n * 7919);
  x.fillStyle = '#fff';
  for (let i = 0; i < 70 * (1 - t) ** 1.5; i++) {
    x.globalAlpha = 0.25 + alea() * 0.6;
    x.beginPath();
    x.arc(alea() * L, alea() * H * 0.66, 0.8 + alea() * 1.8, 0, 7);
    x.fill();
  }
  // L'astre descend quand c'est la lune, puis remonte quand c'est le soleil.
  const jour = t > 0.6;
  const y = jour ? H * (0.8 - (t - 0.6) * 0.45) : H * (0.6 + t * 0.26);
  x.globalAlpha = 1;
  x.fillStyle = jour ? '#fbe6bd' : '#e6ecec';
  x.beginPath();
  x.arc(L * 0.5, y, jour ? 78 : 46, 0, 7);
  x.fill();
  // La mer, en bandes.
  for (let i = 0; i < 5; i++) {
    x.fillStyle = new Color(degrade(HAUT, t)).lerp(new Color(degrade(BAS, t)), 0.45 - i * 0.11).getStyle();
    x.beginPath();
    x.moveTo(0, H);
    const base = H * (0.74 + i * 0.052);
    for (let u = 0; u <= L; u += 8) x.lineTo(u, base + Math.sin(u * 0.021 + n + i * 1.9) * (5 + i * 1.6));
    x.lineTo(L, H);
    x.fill();
  }
  const encre = t > 0.72 ? '#14263f' : '#fbf8ef';
  x.fillStyle = encre;
  x.textAlign = 'center';
  x.textBaseline = 'alphabetic';
  x.font = '700 300px "Barlow Condensed", sans-serif';
  x.shadowColor = t > 0.72 ? 'rgba(255,240,210,.5)' : 'rgba(6,14,30,.5)';
  x.shadowBlur = 24;
  x.fillText(String(n), L / 2, 306);
  x.restore();
  const tex = texture(c);
  faces.set(n, tex);
  return tex;
}

export function dosDeCarte(): CanvasTexture {
  const [c, x] = toile(L, H);
  x.fillStyle = '#efece2';
  x.fillRect(0, 0, L, H);
  x.save();
  coins(x, 20, 26);
  x.clip();
  x.fillStyle = '#1d3450';
  x.fillRect(0, 0, L, H);
  // Deux ronds dans l'eau qui se rencontrent : deux joueurs, un seul rythme.
  x.strokeStyle = '#8fb0bd';
  x.lineWidth = 3;
  for (const cy of [H * 0.3, H * 0.7]) {
    for (let r = 14; r < 420; r += 22) {
      x.globalAlpha = Math.max(0.08, 0.75 - r / 480);
      x.beginPath();
      x.arc(L / 2, cy, r, 0, 7);
      x.stroke();
    }
  }
  x.restore();
  return texture(c);
}

/** Plateau en bois sombre, avec un cercle gravé au centre. */
export function bois(l: number, h: number, planches: number, teinte: [number, number, number], couche = 0): CanvasTexture {
  const [c, x] = toile(l, h);
  const alea = graine(4211 + couche);
  const pas = h / planches;
  for (let p = 0; p < planches; p++) {
    const v = 0.86 + alea() * 0.28;
    x.fillStyle = `rgb(${teinte.map((k) => Math.round(k * v)).join()})`;
    x.fillRect(0, p * pas, l, pas + 1);
    for (let i = 0; i < 46; i++) {
      const y = (p + alea()) * pas;
      const clair = alea() > 0.55;
      x.strokeStyle = clair ? 'rgba(255,220,180,.06)' : 'rgba(0,0,0,.13)';
      x.lineWidth = 0.6 + alea() * 2;
      x.beginPath();
      const f = 0.002 + alea() * 0.004;
      const a = 2 + alea() * 5;
      const ph = alea() * 6;
      for (let u = 0; u <= l; u += 24) x.lineTo(u, Math.min((p + 1) * pas, Math.max(p * pas, y + Math.sin(u * f + ph) * a)));
      x.stroke();
    }
    x.fillStyle = 'rgba(0,0,0,.5)';
    x.fillRect(0, p * pas, l, 2.5);
    x.fillStyle = 'rgba(255,225,190,.07)';
    x.fillRect(0, p * pas + 2.5, l, 2);
  }
  const t = texture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

export interface Regard {
  /** 0 fermé, 1 ouvert. */
  ouverture: number;
  x: number;
  y: number;
  humeur: 'calme' | 'content' | 'desole' | 'surpris' | 'soulage';
}

/** Écran du robot : deux yeux dessinés, rien d'autre. */
export function ecranDuRobot(): { texture: CanvasTexture; dessiner: (r: Regard) => void } {
  const [c, x] = toile(512, 320);
  const t = texture(c);
  let cle = '';
  const dessiner = (r: Regard) => {
    const k = `${r.humeur}${r.ouverture.toFixed(2)}${r.x.toFixed(2)}${r.y.toFixed(2)}`;
    if (k === cle) return;
    cle = k;
    const fond = x.createRadialGradient(256, 140, 20, 256, 160, 330);
    fond.addColorStop(0, '#12303a');
    fond.addColorStop(1, '#050e14');
    x.fillStyle = fond;
    x.fillRect(0, 0, 512, 320);
    for (const cote of [-1, 1]) {
      const cx = 256 + cote * 98 + r.x * 34;
      const cy = 160 + r.y * 26;
      x.save();
      x.translate(cx, cy);
      x.shadowColor = '#ffc977';
      x.shadowBlur = 34;
      x.fillStyle = x.strokeStyle = '#ffdf9f';
      if (r.humeur === 'content') {
        x.lineWidth = 25;
        x.lineCap = 'round';
        x.beginPath();
        x.arc(0, 28, 50, Math.PI * 1.14, Math.PI * 1.86);
        x.stroke();
      } else if (r.humeur === 'soulage') {
        // Paupières closes, le temps de souffler.
        x.lineWidth = 20;
        x.lineCap = 'round';
        x.beginPath();
        x.arc(0, -26, 48, Math.PI * 0.2, Math.PI * 0.8);
        x.stroke();
      } else {
        const h = Math.max(7, (r.humeur === 'surpris' ? 146 : 124) * r.ouverture);
        const l = r.humeur === 'surpris' ? 92 : 80;
        x.beginPath();
        x.roundRect(-l / 2, -h / 2, l, h, Math.min(l, h) / 2);
        x.fill();
        if (r.humeur === 'desole') {
          // Une paupière inclinée, coupée dans l'œil.
          x.shadowBlur = 0;
          x.fillStyle = '#0c222b';
          x.beginPath();
          x.moveTo(-70, -90);
          x.lineTo(70, -90);
          x.lineTo(70, cote < 0 ? -62 : -4);
          x.lineTo(-70, cote < 0 ? -4 : -62);
          x.fill();
        }
      }
      x.restore();
    }
    x.fillStyle = 'rgba(0,0,0,.16)';
    for (let y = 0; y < 320; y += 5) x.fillRect(0, y, 512, 1.6);
    t.needsUpdate = true;
  };
  dessiner({ ouverture: 1, x: 0, y: 0, humeur: 'calme' });
  return { texture: t, dessiner };
}

/** Halo doux pour la lampe et les flammes. */
export function halo(): CanvasTexture {
  const [c, x] = toile(128, 128);
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,.42)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return texture(c);
}
