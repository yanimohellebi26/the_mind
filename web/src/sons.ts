// Sons synthétisés par Web Audio, déclenchés seulement par une carte posée ou une fin de manche.
import { lire, ecrire } from './memoire';

let contexte: AudioContext | null = null;
let sortie: GainNode;
let actif = lire('son') !== 'non';

export const sonActif = () => actif;

export function basculerSon(): boolean {
  actif = !actif;
  ecrire('son', actif ? 'oui' : 'non');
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

/** Goutte grave pour vous, cloche de bouée pour le robot ; plus haut quand l'eau monte. */
export function sonPose(qui: 'vous' | 'robot', carte: number): void {
  const base = 180 + carte * 5;
  if (qui === 'vous') {
    note('sine', base * 1.8, base, 0, 0.2, 0.5);
  } else {
    note('triangle', base * 2.5, base * 2.48, 0, 0.55, 0.3);
    note('sine', base * 6.7, base * 6.68, 0, 0.3, 0.07);
  }
}

/** Trois notes qui montent et se posent. */
export function sonReussite(): void {
  [392, 523.25, 659.25].forEach((f, i) => note('sine', f, f, i * 0.14, 0.9 - i * 0.1, 0.28));
}

/** Lame de fond : bruit filtré qui descend. */
export function sonErreur(): void {
  if (!contexte || !actif) return;
  const t = contexte.currentTime;
  const tampon = contexte.createBuffer(1, contexte.sampleRate * 1.3, contexte.sampleRate);
  const donnees = tampon.getChannelData(0);
  for (let i = 0; i < donnees.length; i++) donnees[i] = Math.random() * 2 - 1;
  const bruit = contexte.createBufferSource();
  bruit.buffer = tampon;
  const filtre = contexte.createBiquadFilter();
  filtre.type = 'lowpass';
  filtre.frequency.setValueAtTime(1400, t);
  filtre.frequency.exponentialRampToValueAtTime(90, t + 1.2);
  const g = contexte.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.7, t + 0.12);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 1.25);
  bruit.connect(filtre).connect(g).connect(sortie);
  bruit.start(t);
  note('sawtooth', 130, 46, 0, 0.8, 0.22);
}
