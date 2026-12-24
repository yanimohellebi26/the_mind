// Accueil et fin : le robot et ses objets tiennent dans la place que la colonne de texte laisse libre.
import { PerspectiveCamera, Vector3 } from 'three';

/** Position de la caméra quand un texte occupe la gauche de l'écran. */
export const VUES = {
  accueil: { oeil: new Vector3(0.5, 2.75, 4.6), vise: new Vector3(0.2, 1.45, -4.2) },
  fin: { oeil: new Vector3(0.4, 2.9, 5.0), vise: new Vector3(0.1, 1.5, -4.6) },
} as const;

/** Les bougies se serrent près du robot, sinon elles passeraient sous le texte. */
export const BOUGIES_SERREES = new Vector3(1.3, 0, -1.2);

/** Contour du sujet : bougies à gauche, éventail à droite, pupitre devant, tête au-dessus. */
export const SUJET = [
  new Vector3(-4.75, 0, -1.4).add(BOUGIES_SERREES), new Vector3(-3.95, 0, -0.85).add(BOUGIES_SERREES),
  new Vector3(-4.55, 1.8, -1.4).add(BOUGIES_SERREES),
  new Vector3(2.25, 1.35, -2.25), new Vector3(1.95, 0.55, -2.25),
  new Vector3(-0.92, 0.1, 0.42), new Vector3(0.92, 0.1, 0.42),
  new Vector3(-1.45, 1.28, -4.1), new Vector3(1.45, 1.28, -4.1),
];

export interface Cadrage {
  zoom: number;
  /** Décalage de l'image vers la droite, en pixels. */
  decalage: number;
}

export const champ = (l: number, h: number) => Math.max(42, 42 + (1.5 - l / h) * 14);

/** Bords gauche et droit du sujet, en pixels, avant tout zoom. */
export function etendue(vue: keyof typeof VUES, l: number, h: number): [number, number] {
  const camera = new PerspectiveCamera(champ(l, h), l / h, 0.1, 60);
  camera.position.copy(VUES[vue].oeil);
  camera.lookAt(VUES[vue].vise);
  camera.updateMatrixWorld();
  const x = SUJET.map((p) => (p.clone().project(camera).x + 1) * l / 2);
  return [Math.min(...x), Math.max(...x)];
}

export function cadrerSujet(vue: keyof typeof VUES, l: number, h: number, bordTexte: number): Cadrage {
  const [min, max] = etendue(vue, l, h);
  const gauche = bordTexte + 28;
  const droite = l - 28;
  const zoom = Math.min(1, Math.max(0.4, (droite - gauche) / (max - min)));
  return { zoom, decalage: (gauche + droite) / 2 - l / 2 - ((min + max) / 2 - l / 2) * zoom };
}
