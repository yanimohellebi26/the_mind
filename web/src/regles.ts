// Base de la version C (mind/src/serveur.c) : 2 joueurs, cartes de 1 à 50, n cartes à la manche n.
// La version Web ajoute ce que le jeu de société prévoit : des vies, des étoiles et des récompenses.
export const MAX_CARTES = 50;
export const MAX_MANCHES = 8;
export const VIES_DEPART = 3;
export const ETOILES_DEPART = 1;

export type Gain = 'vie' | 'etoile' | null;

/** Récompense à la fin d'une manche, dans l'ordre du jeu de société. */
export function gainDeLaManche(manche: number): Gain {
  if (manche === 2 || manche === 5) return 'etoile';
  return manche === 3 || manche === 6 ? 'vie' : null;
}

export type Hasard = () => number;

/** Première carte posée trop tôt (plus grande que la suivante), ou 0 si l'ordre est bon. */
export function premiereCarteMalPlacee(cartes: readonly number[]): number {
  for (let i = 0; i < cartes.length - 1; i++) {
    if (cartes[i] > cartes[i + 1]) return cartes[i];
  }
  return 0;
}

/** Tire n cartes toutes différentes entre 1 et 50. */
export function tirer(n: number, hasard: Hasard): number[] {
  const paquet = Array.from({ length: MAX_CARTES }, (_, i) => i + 1);
  return Array.from({ length: n }, () => paquet.splice(Math.floor(hasard() * paquet.length), 1)[0]);
}

/** Deux mains triées de « manche » cartes chacune. */
export function distribuer(manche: number, hasard: Hasard): [number[], number[]] {
  const cartes = tirer(2 * manche, hasard);
  const trier = (main: number[]) => main.sort((a, b) => a - b);
  return [trier(cartes.slice(0, manche)), trier(cartes.slice(manche))];
}
