// Sons synthétisés par Web Audio, déclenchés seulement par une carte posée ou une fin de manche.
import { lire, ecrire } from './memoire';

let contexte: AudioContext | null = null;
let sortie: GainNode;
let fond: GainNode | null = null;
let actif = lire('son') !== 'non';

export const sonActif = () => actif;

export function basculerSon(): boolean {
  actif = !actif;
  ecrire('son', actif ? 'oui' : 'non');
  if (fond && contexte) fond.gain.setTargetAtTime(actif ? 0.12 : 0, contexte.currentTime, 0.2);
  return actif;
}

/** À appeler depuis un geste du joueur : les navigateurs l'exigent. */
export function preparerSon(): void {
  if (contexte) {
    void contexte.resume();
    return;
  }
  if (!('AudioContext' in window)) return;
  contexte = new AudioContext();
  sortie = contexte.createGain();
  sortie.gain.value = 0.5;
  sortie.connect(contexte.destination);
  mer();
}

/** La mer derrière la fenêtre : un souffle filtré, très bas, qui va et vient. */
function mer(): void {
  if (!contexte) return;
  const c = contexte;
  const tampon = c.createBuffer(1, c.sampleRate * 6, c.sampleRate);
  const d = tampon.getChannelData(0);
  let brun = 0;
  for (let i = 0; i < d.length; i++) {
    brun = (brun + (Math.random() * 2 - 1) * 0.03) / 1.03;
    // Fondu aux deux bouts pour une boucle sans clic.
    d[i] = brun * 6 * Math.min(1, i / 9000, (d.length - i) / 9000);
  }
  const bruit = c.createBufferSource();
  bruit.buffer = tampon;
  bruit.loop = true;
  const filtre = c.createBiquadFilter();
  filtre.type = 'lowpass';
  filtre.frequency.value = 420;
  fond = c.createGain();
  fond.gain.value = actif ? 0.12 : 0;
  const houle = c.createOscillator();
  houle.frequency.value = 0.11;
  const ampleur = c.createGain();
  ampleur.gain.value = 170;
  houle.connect(ampleur).connect(filtre.frequency);
  bruit.connect(filtre).connect(fond).connect(sortie);
  bruit.start();
  houle.start();
}

function note(type: OscillatorType, de: number, a: number, debut: number, duree: number, volume: number): void {
  if (!contexte || !actif) return;
  const t = contexte.currentTime + debut;
  const o = contexte.createOscillator();
  const g = contexte.createGain();
  o.type = type;
  o.frequency.setValueAtTime(de, t);
  o.frequency.exponentialRampToValueAtTime(a, t + duree);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(volume, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
  o.connect(g).connect(sortie);
  o.start(t);
  o.stop(t + duree + 0.02);
}

/** Carte frappée sur le bois. */
function carton(debut: number, volume: number, aigu = 1900): void {
  if (!contexte || !actif) return;
  const t = contexte.currentTime + debut;
  const tampon = contexte.createBuffer(1, contexte.sampleRate * 0.09, contexte.sampleRate);
  const d = tampon.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 5;
  const bruit = contexte.createBufferSource();
  bruit.buffer = tampon;
  const filtre = contexte.createBiquadFilter();
  filtre.type = 'bandpass';
  filtre.frequency.value = aigu;
  filtre.Q.value = 0.7;
  const g = contexte.createGain();
  g.gain.value = volume;
  bruit.connect(filtre).connect(g).connect(sortie);
  bruit.start(t);
}

export function sonDistribution(n: number): void {
  for (let i = 0; i < 2 * n; i++) carton(i * 0.045, 0.35, 2600);
}

/** La carte claque sur le pupitre ; une note monte avec la nuit. */
export function sonPose(qui: 'vous' | 'robot', carte: number, retard = 0): void {
  const base = 196 * 2 ** (carte / 50);
  carton(0.2 + retard, 0.9, qui === 'vous' ? 1500 : 2100);
  note(qui === 'vous' ? 'sine' : 'triangle', base, base * 0.998, 0.2 + retard, 0.9, qui === 'vous' ? 0.26 : 0.2);
  note('sine', base * 2, base * 1.996, 0.2 + retard, 0.5, 0.06);
}

/** Deux cartes qui se suivent : deux notes voisines qui se rejoignent. */
export function sonJuste(retard = 0): void {
  note('sine', 740, 783.99, 0.42 + retard, 1.1, 0.13);
  note('sine', 830.6, 783.99, 0.42 + retard, 1.1, 0.13);
}

export function sonEtoile(): void {
  for (let i = 0; i < 5; i++) note('triangle', 1500 + i * 320, 1380 + i * 320, i * 0.07, 0.24, 0.1);
  note('sine', 2093, 2090, 0.75, 1.4, 0.16);
}

/** Lever du soleil : un accord qui s'ouvre. */
export function sonAube(): void {
  [196, 293.66, 392, 493.88, 587.33, 783.99].forEach((f, i) => note('sine', f, f, i * 0.32, 4 - i * 0.3, 0.2));
}

/** Trois notes qui montent et se posent. */
export function sonReussite(): void {
  [392, 523.25, 659.25].forEach((f, i) => note('sine', f, f, i * 0.14, 0.9 - i * 0.1, 0.28));
}

/** Une bougie soufflée, et une note basse. */
export function sonErreur(): void {
  if (!contexte || !actif) return;
  const t = contexte.currentTime + 0.35;
  const tampon = contexte.createBuffer(1, contexte.sampleRate * 0.7, contexte.sampleRate);
  const d = tampon.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const bruit = contexte.createBufferSource();
  bruit.buffer = tampon;
  const filtre = contexte.createBiquadFilter();
  filtre.type = 'bandpass';
  filtre.Q.value = 0.6;
  filtre.frequency.setValueAtTime(1300, t);
  filtre.frequency.exponentialRampToValueAtTime(260, t + 0.6);
  const g = contexte.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.5, t + 0.08);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
  bruit.connect(filtre).connect(g).connect(sortie);
  bruit.start(t);
  note('sine', 110, 82, 0.35, 1.3, 0.4);
  note('triangle', 233.08, 220, 0.35, 0.9, 0.12);
}
