// Même robot que la version C : la table contient toutes les prédictions du modèle XGBoost
// (mind/scripts/exporter_table.py). Équivalent de mind/src/decision.py.
import table from './robot-table.json';

/** Attentes déjà observées chez le joueur. Les délais sont en secondes du modèle. */
export interface Observations {
  delais: number;
  ecarts: number;
  n: number;
}

export type Robot = (ecart: number, vu: Observations) => number;

const MAX_OBSERVATIONS = table.rythmes.length - 1;

/** Délai du robot, en secondes du modèle, avant de poser sa plus petite carte. */
export const delaiDuRobot: Robot = (ecart, vu) => {
  const e = Math.min(Math.max(ecart, 1), 50);
  if (vu.n <= 0 || vu.ecarts <= 0) return e * table.rythmes[0][0][e - 1];
  const lignes = table.rythmes[Math.min(vu.n, MAX_OBSERVATIONS)];
  const rythme = Math.max(vu.delais / vu.ecarts, table.rythmeMin);
  const i = Math.floor(Math.log2(rythme / table.rythmeMin) * table.pasParOctave + 0.5);
  return e * lignes[Math.min(i, lignes.length - 1)][e - 1];
};

/** Poids, en cartes, des parties passées : assez pour s'en souvenir, assez peu pour changer d'avis. */
export const MEMOIRE = 10;
/** Rythmes gardés d'une partie à l'autre, en secondes du modèle par point : au-delà, la partie suivante serait injouable. */
export const RYTHMES_GARDES = [0.5, 3] as const;

/** Ce que le robot garde d'une partie à la suivante. */
export function retenir(vu: Observations): Observations {
  if (!(vu.n > 0 && vu.ecarts > 0 && vu.delais >= 0)) return { delais: 0, ecarts: 0, n: 0 };
  const rythme = Math.min(RYTHMES_GARDES[1], Math.max(RYTHMES_GARDES[0], vu.delais / vu.ecarts));
  const n = Math.min(vu.n, MEMOIRE);
  const ecarts = (vu.ecarts * n) / vu.n;
  return { delais: rythme * ecarts, ecarts, n };
}
