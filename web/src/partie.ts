// Moteur d'une partie, sans affichage. L'horloge est fournie, donc testable.
import { distribuer, MAX_MANCHES, premiereCarteMalPlacee, type Hasard } from './regles';
import { delaiDuRobot, type Observations, type Robot } from './robot';

/** Le jeu en ligne va deux fois plus vite que le modèle : 1 s du modèle dure 0,5 s. */
export const ECHELLE = 0.5;

export type Joueur = 'vous' | 'robot';
export type Phase = 'avant' | 'manche' | 'entre' | 'perdue' | 'gagnee';

export interface Pose {
  carte: number;
  qui: Joueur;
  manche: number;
  ecart: number;
  /** Secondes réelles depuis la carte précédente. */
  attente: number;
  /** Posée sans attendre, car l'autre main est vide : ne dit rien du rythme. */
  libre: boolean;
}

export interface Faute {
  pose: Pose;
  /** La carte plus petite que l'autre joueur avait encore en main. */
  oubliee: number;
}

/** Ce que l'affichage a le droit de savoir. Le délai choisi par le robot n'y est pas. */
export interface Vue {
  phase: Phase;
  manche: number;
  main: readonly number[];
  cartesRobot: number;
  poses: readonly Pose[];
  faute: Faute | null;
  enPause: boolean;
  /** Secondes réelles depuis la dernière carte posée. */
  ecoule: number;
}

interface Options {
  horloge?: () => number;
  hasard?: Hasard;
  robot?: Robot;
  /** Rythme appris pendant les parties précédentes de la session. */
  observations?: Observations;
  surPose?: (pose: Pose) => void;
}

export class Partie {
  readonly observations: Observations;
  readonly historique: Pose[] = [];
  #horloge: () => number;
  #hasard: Hasard;
  #robot: Robot;
  #surPose: (pose: Pose) => void;
  #phase: Phase = 'avant';
  #manche = 0;
  #mains: Record<Joueur, number[]> = { vous: [], robot: [] };
  #poses: Pose[] = [];
  #faute: Faute | null = null;
  #depart = 0;
  #echeance = Infinity;
  #pause: number | null = null;

  constructor(o: Options = {}) {
    this.#horloge = o.horloge ?? (() => performance.now());
    this.#hasard = o.hasard ?? Math.random;
    this.#robot = o.robot ?? delaiDuRobot;
    this.#surPose = o.surPose ?? (() => {});
    this.observations = o.observations ?? { delais: 0, ecarts: 0, n: 0 };
  }

  get reussies(): number {
    return this.#phase === 'gagnee' || this.#phase === 'entre' ? this.#manche : Math.max(0, this.#manche - 1);
  }

  vue(): Vue {
    return {
      phase: this.#phase,
      manche: this.#manche,
      main: [...this.#mains.vous],
      cartesRobot: this.#mains.robot.length,
      poses: [...this.#poses],
      faute: this.#faute,
      enPause: this.#pause !== null,
      ecoule: this.#phase === 'manche' ? this.#attente() : 0,
    };
  }

  /** Distribue la manche suivante. Le temps ne court qu'après lancer(). */
  distribuer(): void {
    if (this.#phase !== 'avant' && this.#phase !== 'entre') return;
    this.#manche++;
    [this.#mains.vous, this.#mains.robot] = distribuer(this.#manche, this.#hasard);
    this.#poses = [];
    this.#phase = 'avant';
  }

  lancer(): void {
    if (this.#phase !== 'avant' || this.#manche === 0) return;
    this.#phase = 'manche';
    this.#pause = null;
    this.#nouveauTour();
  }

  /** Vous posez votre plus petite carte. */
  poser(): void {
    if (this.#phase === 'manche' && this.#pause === null) this.#jouer('vous');
  }

  /** À appeler régulièrement : pose la carte du robot quand son heure est venue. */
  avancer(): void {
    if (this.#phase === 'manche' && this.#pause === null && this.#horloge() >= this.#echeance) this.#jouer('robot');
  }

  mettreEnPause(): void {
    if (this.#phase === 'manche') this.#pause ??= this.#horloge();
  }

  reprendre(): void {
    if (this.#pause === null) return;
    const duree = this.#horloge() - this.#pause;
    this.#depart += duree;
    this.#echeance += duree;
    this.#pause = null;
  }

  #derniere(): number {
    return this.#poses.at(-1)?.carte ?? 0;
  }

  #attente(): number {
    return ((this.#pause ?? this.#horloge()) - this.#depart) / 1000;
  }

  #nouveauTour(): void {
    this.#depart = this.#horloge();
    const delai = this.#robot(this.#mains.robot[0] - this.#derniere(), this.observations);
    this.#echeance = this.#depart + delai * ECHELLE * 1000;
  }

  #enregistrer(qui: Joueur, libre: boolean): Pose {
    const carte = this.#mains[qui].shift()!;
    const pose: Pose = {
      carte, qui, libre,
      manche: this.#manche,
      ecart: carte - this.#derniere(),
      attente: libre ? 0 : this.#attente(),
    };
    this.#poses.push(pose);
    this.historique.push(pose);
    this.#surPose(pose);
    return pose;
  }

  #jouer(qui: Joueur): void {
    const autre: Joueur = qui === 'vous' ? 'robot' : 'vous';
    const pose = this.#enregistrer(qui, false);
    const oubliee = this.#mains[autre][0];
    if (premiereCarteMalPlacee([pose.carte, oubliee]) !== 0) {
      this.#faute = { pose, oubliee };
      this.#phase = 'perdue';
      return;
    }
    if (qui === 'vous') {
      this.observations.delais += pose.attente / ECHELLE;
      this.observations.ecarts += pose.ecart;
      this.observations.n++;
    }
    if (this.#mains[qui].length > 0) {
      this.#nouveauTour();
      return;
    }
    // Une main vide : le reste est forcément dans l'ordre.
    while (this.#mains[autre].length > 0) this.#enregistrer(autre, true);
    this.#phase = this.#manche === MAX_MANCHES ? 'gagnee' : 'entre';
  }
}

/** Rythme moyen, en secondes réelles par point d'écart, ou null sans carte attendue. */
export function rythmeMoyen(poses: readonly Pose[], qui: Joueur): number | null {
  const attendues = poses.filter((p) => p.qui === qui && !p.libre);
  const ecarts = attendues.reduce((s, p) => s + p.ecart, 0);
  return ecarts ? attendues.reduce((s, p) => s + p.attente, 0) / ecarts : null;
}
