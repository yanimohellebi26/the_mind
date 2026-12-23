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
