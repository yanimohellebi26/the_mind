// Moteur d'une partie, sans affichage. L'horloge est fournie, donc testable.
import { distribuer, ETOILES_DEPART, gainDeLaManche, MAX_MANCHES, VIES_DEPART, type Gain, type Hasard } from './regles';
import { delaiDuRobot, type Observations, type Robot } from './robot';

/** Le jeu en ligne va plus vite que le modèle : 1 s du modèle dure 0,4 s. */
export const ECHELLE = 0.4;

export type Joueur = 'vous' | 'robot';
/** « arret » : une faute ou une étoile vient d'avoir lieu, le temps attend continuer(). */
export type Phase = 'avant' | 'manche' | 'arret' | 'entre' | 'perdue' | 'gagnee';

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
  /** Cartes plus petites que l'autre joueur avait encore en main : elles sont défaussées. */
  oubliees: readonly number[];
}

export interface Etoile {
  vous: number | null;
  robot: number | null;
}

/** Ce que l'affichage a le droit de savoir. Le délai choisi par le robot n'y est pas. */
export interface Vue {
  phase: Phase;
  manche: number;
  vies: number;
  etoiles: number;
  main: readonly number[];
  cartesRobot: number;
  /** Toutes les cartes restantes sont au-dessus de ce nombre. */
  niveau: number;
  poses: readonly Pose[];
  faute: Faute | null;
  gain: Gain;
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
  surFaute?: (faute: Faute) => void;
  surEtoile?: (etoile: Etoile) => void;
}

export class Partie {
  readonly observations: Observations;
  readonly historique: Pose[] = [];
  readonly fautes: Faute[] = [];
  #horloge: () => number;
  #hasard: Hasard;
  #robot: Robot;
  #surPose: (pose: Pose) => void;
  #surFaute: (faute: Faute) => void;
  #surEtoile: (etoile: Etoile) => void;
  #phase: Phase = 'avant';
  #manche = 0;
  #vies = VIES_DEPART;
  #etoiles = ETOILES_DEPART;
  #mains: Record<Joueur, number[]> = { vous: [], robot: [] };
  #poses: Pose[] = [];
  #niveau = 0;
  #faute: Faute | null = null;
  #gain: Gain = null;
  #depart = 0;
  #echeance = Infinity;
  #pause: number | null = null;

  constructor(o: Options = {}) {
    this.#horloge = o.horloge ?? (() => performance.now());
    this.#hasard = o.hasard ?? Math.random;
    this.#robot = o.robot ?? delaiDuRobot;
    this.#surPose = o.surPose ?? (() => {});
    this.#surFaute = o.surFaute ?? (() => {});
    this.#surEtoile = o.surEtoile ?? (() => {});
    this.observations = o.observations ?? { delais: 0, ecarts: 0, n: 0 };
  }

  get reussies(): number {
    return this.#phase === 'gagnee' || this.#phase === 'entre' ? this.#manche : Math.max(0, this.#manche - 1);
  }

  vue(): Vue {
    return {
      phase: this.#phase,
      manche: this.#manche,
      vies: this.#vies,
      etoiles: this.#etoiles,
      main: [...this.#mains.vous],
      cartesRobot: this.#mains.robot.length,
      niveau: this.#niveau,
      poses: [...this.#poses],
      faute: this.#faute,
      gain: this.#gain,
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
    this.#niveau = 0;
    this.#faute = null;
    this.#gain = null;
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

  /** Chacun montre et défausse sa plus petite carte. Le robot accepte toujours. */
  lancerEtoile(): void {
    if (this.#phase !== 'manche' || this.#pause !== null || this.#etoiles === 0) return;
    this.#etoiles--;
    const vous = this.#mains.vous.shift() ?? null;
    const robot = this.#mains.robot.shift() ?? null;
    // Tout ce qui reste en main est plus grand que la plus petite des deux cartes montrées.
    this.#niveau = Math.max(this.#niveau, Math.min(vous ?? Infinity, robot ?? Infinity));
    this.#phase = 'arret';
    this.#surEtoile({ vous, robot });
  }

  /** Reprend après une faute ou une étoile. */
  continuer(): void {
    if (this.#phase !== 'arret') return;
    this.#faute = null;
    if (this.#vies === 0) this.#phase = 'perdue';
    else this.#suite();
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

  #attente(): number {
    return ((this.#pause ?? this.#horloge()) - this.#depart) / 1000;
  }

  #nouveauTour(): void {
    this.#depart = this.#horloge();
    const delai = this.#robot(this.#mains.robot[0] - this.#niveau, this.observations);
    this.#echeance = this.#depart + delai * ECHELLE * 1000;
  }

  #observer(attente: number, ecart: number): void {
    this.observations.delais += attente / ECHELLE;
    this.observations.ecarts += ecart;
    this.observations.n++;
  }

  #enregistrer(qui: Joueur, libre: boolean): Pose {
    const carte = this.#mains[qui].shift()!;
    const pose: Pose = {
      carte, qui, libre,
      manche: this.#manche,
      ecart: carte - this.#niveau,
      attente: libre ? 0 : this.#attente(),
    };
    this.#niveau = carte;
    this.#poses.push(pose);
    this.historique.push(pose);
    this.#surPose(pose);
    return pose;
  }

  #jouer(qui: Joueur): void {
    const autre: Joueur = qui === 'vous' ? 'robot' : 'vous';
    const avant = this.#niveau;
    const pose = this.#enregistrer(qui, false);
    const oubliees = this.#mains[autre].filter((c) => c < pose.carte);
    if (oubliees.length > 0) {
      // Le robot est parti trop tôt : vous attendiez encore, donc votre rythme est au moins celui-là.
      if (qui === 'robot') this.#observer(pose.attente, oubliees[0] - avant);
      this.#mains[autre] = this.#mains[autre].filter((c) => c > pose.carte);
      this.#vies--;
      this.#faute = { pose, oubliees };
      this.fautes.push(this.#faute);
      this.#phase = 'arret';
      this.#surFaute(this.#faute);
      return;
    }
    if (qui === 'vous') this.#observer(pose.attente, pose.ecart);
    this.#suite();
  }

  #suite(): void {
    if (this.#mains.vous.length > 0 && this.#mains.robot.length > 0) {
      this.#phase = 'manche';
      this.#nouveauTour();
      return;
    }
    // Une main vide : le reste est forcément dans l'ordre.
    const reste: Joueur = this.#mains.vous.length > 0 ? 'vous' : 'robot';
    while (this.#mains[reste].length > 0) this.#enregistrer(reste, true);
    if (this.#manche === MAX_MANCHES) {
      this.#phase = 'gagnee';
      return;
    }
    this.#gain = gainDeLaManche(this.#manche);
    if (this.#gain === 'vie') this.#vies++;
    if (this.#gain === 'etoile') this.#etoiles++;
    this.#phase = 'entre';
  }
}

/** Rythme moyen, en secondes réelles par point d'écart, ou null sans carte attendue. */
export function rythmeMoyen(poses: readonly Pose[], qui: Joueur): number | null {
  const attendues = poses.filter((p) => p.qui === qui && !p.libre);
  const ecarts = attendues.reduce((s, p) => s + p.ecart, 0);
  return ecarts ? attendues.reduce((s, p) => s + p.attente, 0) / ecarts : null;
}
