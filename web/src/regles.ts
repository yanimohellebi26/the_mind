// Base de la version C (mind/src/serveur.c) : 2 joueurs, cartes de 1 à 50, n cartes à la manche n.
// La version Web ajoute ce que le jeu de société prévoit : des vies, des étoiles et des récompenses.
export const MAX_CARTES = 50;
export const MAX_MANCHES = 8;
export const VIES_DEPART = 3;
export const ETOILES_DEPART = 1;
/** La première manche sert de leçon : de petites cartes, donc une attente courte. */
export const MAX_LECON = 20;

export type Nuit = 'claire' | 'noire';
/** La nuit noire se joue sans lampe, avec deux bougies et aucune étoile. */
export const NUITS: Record<Nuit, { vies: number; etoiles: number }> = {
  claire: { vies: VIES_DEPART, etoiles: ETOILES_DEPART },
  noire: { vies: 2, etoiles: 0 },
};

export type Gain = 'vie' | 'etoile' | null;

/** Récompense à la fin d'une manche, dans l'ordre du jeu de société. */
export function gainDeLaManche(manche: number, nuit: Nuit = 'claire'): Gain {
  if (manche === 2 || manche === 5) return nuit === 'noire' ? null : 'etoile';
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

/** Tire n cartes toutes différentes entre 1 et max. */
export function tirer(n: number, hasard: Hasard, max = MAX_CARTES): number[] {
  const paquet = Array.from({ length: max }, (_, i) => i + 1);
  return Array.from({ length: n }, () => paquet.splice(Math.floor(hasard() * paquet.length), 1)[0]);
}

/** Deux mains triées de « manche » cartes chacune. */
export function distribuer(manche: number, hasard: Hasard): [number[], number[]] {
  const cartes = tirer(2 * manche, hasard, manche === 1 ? MAX_LECON : MAX_CARTES);
  const trier = (main: number[]) => main.sort((a, b) => a - b);
  return [trier(cartes.slice(0, manche)), trier(cartes.slice(manche))];
}
