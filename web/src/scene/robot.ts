// Le partenaire de jeu : un vieux robot émaillé, assis de l'autre côté de la table.
import {
  CapsuleGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion,
  SphereGeometry, TorusGeometry, Vector3, type Object3D,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ecranDuRobot, type Regard } from './textures';

const HAUT = new Vector3(0, 1, 0);
const BRAS = 1.2;
const AVANT_BRAS = 1.3;

const email = new MeshStandardMaterial({ color: '#6f8f98', roughness: 0.42, metalness: 0.15 });
const creme = new MeshStandardMaterial({ color: '#cfcab8', roughness: 0.5, metalness: 0.05 });
const acier = new MeshStandardMaterial({ color: '#7d8587', roughness: 0.38, metalness: 0.85 });
const sombre = new MeshStandardMaterial({ color: '#1a2329', roughness: 0.6, metalness: 0.4 });
const laiton = new MeshStandardMaterial({ color: '#b08a4e', roughness: 0.35, metalness: 0.85 });

function piece(parent: Object3D, g: ConstructorParameters<typeof Mesh>[0], m: MeshStandardMaterial, x = 0, y = 0, z = 0): Mesh {
  const o = new Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  parent.add(o);
  return o;
}

class Bras {
  readonly cible = new Vector3();
  readonly main = new Vector3();
  #epaule: Vector3;
  #cote: number;
  #haut: Mesh;
  #bas: Mesh;
  #coude: Mesh;
  #poing = new Group();

  constructor(parent: Object3D, epaule: Vector3, cote: number, repos: Vector3) {
    this.#epaule = epaule;
    this.#cote = cote;
    piece(parent, new SphereGeometry(0.3, 24, 18), email, epaule.x, epaule.y, epaule.z);
    this.#haut = piece(parent, new CapsuleGeometry(0.13, BRAS - 0.2, 6, 14), acier);
    this.#bas = piece(parent, new CapsuleGeometry(0.17, AVANT_BRAS - 0.4, 6, 16), email);
    this.#coude = piece(parent, new SphereGeometry(0.18, 20, 14), laiton);
    // Une main simple : une paume et trois doigts.
    piece(this.#poing, new RoundedBoxGeometry(0.34, 0.16, 0.36, 3, 0.07), sombre);
    for (const x of [-0.12, 0, 0.12]) {
      const d = piece(this.#poing, new CapsuleGeometry(0.052, 0.2, 4, 10), acier, x, -0.02, 0.27);
      d.rotation.x = Math.PI / 2 + 0.35;
    }
    const pouce = piece(this.#poing, new CapsuleGeometry(0.052, 0.13, 4, 10), acier, -cote * 0.22, 0, 0.08);
    pouce.rotation.set(Math.PI / 2, 0, cote * 0.7);
    parent.add(this.#poing);
    this.cible.copy(repos);
    this.main.copy(repos);
  }

  bouger(dt: number, vitesse: number): void {
    this.main.lerp(this.cible, 1 - Math.exp(-vitesse * dt));
    const e = this.#epaule;
    const vers = this.main.clone().sub(e);
    const d = Math.min(vers.length(), BRAS + AVANT_BRAS - 0.02);
    vers.normalize();
    const a = (BRAS * BRAS - AVANT_BRAS * AVANT_BRAS + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, BRAS * BRAS - a * a));
    const pole = new Vector3(this.#cote * 0.8, -0.65, -0.1);
    pole.addScaledVector(vers, -pole.dot(vers)).normalize();
    const coude = e.clone().addScaledVector(vers, a).addScaledVector(pole, h);
    const bout = e.clone().addScaledVector(vers, d);
    this.#poser(this.#haut, e, coude);
    this.#poser(this.#bas, coude, bout);
    this.#coude.position.copy(coude);
    this.#poing.position.copy(bout);
    this.#poing.rotation.set(0.25, -this.#cote * 0.35, 0);
  }

  #poser(m: Mesh, a: Vector3, b: Vector3): void {
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.copy(new Quaternion().setFromUnitVectors(HAUT, b.clone().sub(a).normalize()));
  }
}

export type Humeur = Regard['humeur'];

/** Où il regarde en attendant : vous, ses cartes, la pile, la fenêtre, votre main. */
const REGARDS = [[0, 0.1], [0.85, 0.6], [0, 0.8], [-0.95, -0.5], [0, 0.1], [0.15, 0.45]] as const;

export class RobotEnScene {
  readonly groupe = new Group();
  readonly droite: Bras;
  readonly gauche: Bras;
  /** Où il regarde, en coordonnées de l'écran : x et y entre -1 et 1. */
  readonly regard = { x: 0, y: 0 };
  #tete = new Group();
  #ecran = ecranDuRobot();
  #vu = { x: 0, y: 0 };
  #humeur: Humeur = 'calme';
  #finHumeur = 0;
  #clin = 2;
  #penche = 0;
  #attention = 0;
  #tour = 0;
  #affaisse = 0;
  /** Pendant une manche, son regard se promène. */
  attend = false;
  #temps = 0;

  constructor(reposDroite: Vector3, reposGauche: Vector3) {
    const g = this.groupe;
    // Buste
    piece(g, new RoundedBoxGeometry(1.9, 1.75, 1.05, 5, 0.3), email, 0, 0.75, -4.2);
    piece(g, new RoundedBoxGeometry(1.25, 0.95, 0.12, 4, 0.05), creme, 0, 0.86, -3.66);
    const cadran = piece(g, new TorusGeometry(0.21, 0.035, 10, 32), laiton, -0.28, 0.98, -3.59);
    cadran.castShadow = false;
    piece(g, new CylinderGeometry(0.19, 0.19, 0.03, 28), sombre, -0.28, 0.98, -3.6).rotation.x = Math.PI / 2;
    for (let i = 0; i < 4; i++) piece(g, new RoundedBoxGeometry(0.42, 0.045, 0.03, 2, 0.015), sombre, 0.3, 1.12 - i * 0.11, -3.59);
    piece(g, new CylinderGeometry(0.2, 0.26, 0.34, 20), sombre, 0, 1.76, -4.2);
    for (const y of [1.68, 1.79]) piece(g, new TorusGeometry(0.24, 0.035, 8, 24), acier, 0, y, -4.2).rotation.x = Math.PI / 2;
    // Tête
    const t = this.#tete;
    t.position.set(0, 1.92, -4.15);
    g.add(t);
    piece(t, new RoundedBoxGeometry(2.02, 1.3, 1.1, 6, 0.32), email, 0, 0.66, 0);
    piece(t, new RoundedBoxGeometry(1.72, 1.02, 0.16, 5, 0.2), creme, 0, 0.66, 0.52);
    const verre = new Mesh(new PlaneGeometry(1.42, 0.8), new MeshBasicMaterial({ map: this.#ecran.texture, toneMapped: false }));
    verre.position.set(0, 0.66, 0.606);
    t.add(verre);
    const bord = piece(t, new RoundedBoxGeometry(1.52, 0.9, 0.1, 5, 0.12), sombre, 0, 0.66, 0.553);
    bord.castShadow = false;
    for (const c of [-1, 1]) {
      const oreille = piece(t, new CylinderGeometry(0.26, 0.3, 0.2, 28), laiton, c * 1.08, 0.66, 0);
      oreille.rotation.z = Math.PI / 2;
      piece(t, new CylinderGeometry(0.13, 0.13, 0.24, 20), sombre, c * 1.11, 0.66, 0).rotation.z = Math.PI / 2;
    }
    piece(t, new CylinderGeometry(0.022, 0.03, 0.42, 10), acier, 0.55, 1.5, 0);
    piece(t, new SphereGeometry(0.075, 16, 12), laiton, 0.55, 1.74, 0);
    this.droite = new Bras(g, new Vector3(-1.13, 1.28, -4.1), -1, reposDroite);
    this.gauche = new Bras(g, new Vector3(1.13, 1.28, -4.1), 1, reposGauche);
  }

  ressentir(h: Humeur, duree = 1.6): void {
    this.#humeur = h;
    this.#finHumeur = this.#temps + duree;
  }

  /** Un événement public attire son regard, puis il reprend sa ronde. */
  fixer(x: number, y: number, duree: number): void {
    this.regard.x = x;
    this.regard.y = y;
    this.#attention = duree;
  }

  /** La ronde du regard suit un hasard à elle : ni ses cartes ni son délai n'entrent dans cette classe. */
  #promener(dt: number): void {
    this.#attention -= dt;
    if (!this.attend || this.#attention > 0) return;
    this.#tour = (this.#tour + 1 + Math.floor(Math.random() * (REGARDS.length - 1))) % REGARDS.length;
    const [x, y] = REGARDS[this.#tour];
    this.fixer(x, y, 1.1 + Math.random() * 2.2);
  }

  /** Mouvements d'attente : ils ne dépendent que du temps écoulé, jamais du délai choisi. */
  animer(dt: number, calme: boolean): void {
    const t = (this.#temps += dt);
    if (this.#humeur !== 'calme' && t > this.#finHumeur) this.#humeur = 'calme';
    this.#clin -= dt;
    if (this.#clin < -0.16) this.#clin = 2.2 + ((Math.sin(t * 12.9898) * 43758.5453) % 1 + 1) % 1 * 3.4;
    this.#promener(dt);
    const ouverture = this.#clin < 0 ? Math.abs(this.#clin + 0.08) / 0.08 : 1;
    const k = 1 - Math.exp(-7 * dt);
    this.#vu.x += (this.regard.x - this.#vu.x) * k;
    this.#vu.y += (this.regard.y - this.#vu.y) * k;
    this.#ecran.dessiner({ ouverture, x: this.#vu.x, y: this.#vu.y, humeur: this.#humeur });
    const souffle = calme ? 0 : Math.sin(t * 1.35);
    const penche = this.#humeur === 'desole' ? 0.2 : this.#humeur === 'soulage' ? 0.13 : this.#humeur === 'content' ? -0.07 : 0.03;
    this.#penche += (penche - this.#penche) * k * 0.7;
    this.#affaisse += ((this.#humeur === 'soulage' ? 0.09 : this.#humeur === 'desole' ? 0.05 : 0) - this.#affaisse) * k * 0.5;
    this.#tete.rotation.set(this.#penche + this.#vu.y * 0.11 + souffle * 0.008, this.#vu.x * 0.3, calme ? 0 : Math.sin(t * 0.47) * 0.022);
    this.#tete.position.y = 1.92 - this.#affaisse + souffle * 0.014 + (this.#humeur === 'content' && !calme ? Math.abs(Math.sin(t * 7)) * 0.06 : 0);
  }
}
