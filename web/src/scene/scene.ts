// Vue en 3D de la partie. Elle ne reçoit que ce que le joueur a le droit de savoir : la Vue et les événements.
import {
  ACESFilmicToneMapping, Color, FogExp2, Group, HemisphereLight, Mesh, MeshLambertMaterial, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, PointLight,
  PMREMGenerator, Quaternion, Raycaster, Scene, ExtrudeGeometry, Shape, ShapeGeometry, Vector2, Vector3, WebGLRenderer, Euler,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Etoile, Faute, Joueur, Vue } from '../partie';
import { MAX_MANCHES, VIES_DEPART } from '../regles';
import { BOUGIES_SERREES, cadrerSujet, champ, VUES } from './cadrage';
import { Decor, etoileDeMetal } from './decor';
import { RobotEnScene } from './robot';
import { dosDeCarte, faceDeCarte } from './textures';

export type Plan = 'accueil' | 'table' | 'fin';

/** Contrat de la scène : l'interface marche aussi sans elle (navigateur sans WebGL). */
export interface SceneDeJeu {
  plan(p: Plan): void;
  synchroniser(vue: Vue, pressee?: boolean): void;
  /** retard : secondes d'attente avant l'envol, quand plusieurs cartes partent à la suite. */
  posee(qui: Joueur, carte: number, retard?: number): void;
  /** Deux cartes viennent de se suivre à un point près. */
  juste(): void;
  fautive(faute: Faute, qui: Joueur): void;
  etoile(e: Etoile): void;
  humeur(h: 'content' | 'desole' | 'surpris'): void;
  detruire(): void;
}

const AUBE = new Color('#ffd9ae');
const CL = 1;
const CH = 1.45;
const PILE = new Vector3(0, 0.72, -0.6);
const Q_PILE = new Quaternion().setFromEuler(new Euler(-Math.PI / 2 + 0.5, 0, 0));
const REPOS_DROITE = new Vector3(-1.55, 0.2, -2.35);
const REPOS_GAUCHE = new Vector3(1.45, 0.62, -2.5);
const EVENTAIL = new Vector3(1.35, 1.0, -2.2);

function contour(l: number, h: number, r: number): Shape {
  const s = new Shape();
  const [x, y] = [-l / 2, -h / 2];
  s.moveTo(x + r, y).lineTo(x + l - r, y).quadraticCurveTo(x + l, y, x + l, y + r).lineTo(x + l, y + h - r)
    .quadraticCurveTo(x + l, y + h, x + l - r, y + h).lineTo(x + r, y + h).quadraticCurveTo(x, y + h, x, y + h - r)
    .lineTo(x, y + r).quadraticCurveTo(x, y, x + r, y);
  return s;
}

function faceUv(g: ShapeGeometry): ShapeGeometry {
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / CL + 0.5, p.getY(i) / CH + 0.5);
  return g;
}

const forme = contour(CL, CH, 0.075);
const gTranche = new ExtrudeGeometry(forme, { depth: 0.014, bevelEnabled: false });
const gFace = faceUv(new ShapeGeometry(forme, 6));

class Carte {
  readonly groupe = new Group();
  valeur: number | null = null;
  #tranche: Mesh;
  #face: MeshLambertMaterial;
  #ton = 1;
  #tonVoulu = 1;
  #dePos = new Vector3();
  #deQ = new Quaternion();
  #deE = 1;
  #pos = new Vector3();
  #q = new Quaternion();
  #e = 1;
  #t = 1;
  #duree = 1;
  #arc = 0;
  #retard = 0;
  retirer = false;

  constructor(dos: MeshStandardMaterial, tranche: MeshStandardMaterial) {
    this.#face = new MeshLambertMaterial({ color: '#ffffff' });
    const t = this.#tranche = new Mesh(gTranche, tranche);
    t.position.z = -0.007;
    const f = new Mesh(gFace, this.#face);
    f.position.z = 0.0085;
    const d = new Mesh(gFace, dos);
    d.position.z = -0.0085;
    d.rotation.y = Math.PI;
    t.castShadow = true;
    f.receiveShadow = d.receiveShadow = true;
    this.groupe.add(t, f, d);
  }

  montrer(n: number): void {
    this.valeur = n;
    this.#face.map = faceDeCarte(n);
    this.#face.emissiveMap = this.#face.map;
    this.#face.emissive.set('#ffffff');
    this.#face.emissiveIntensity = 0.45;
    this.#face.needsUpdate = true;
  }

  placer(pos: Vector3, q: Quaternion, e = 1): void {
    this.groupe.position.copy(pos);
    this.groupe.quaternion.copy(q);
    this.groupe.scale.setScalar(e);
    this.#pos.copy(pos); this.#q.copy(q); this.#e = e; this.#t = 1;
  }

  vers(pos: Vector3, q: Quaternion, e: number, duree: number, arc = 0, retard = 0): void {
    if (this.#t < 1 || this.#pos.distanceToSquared(pos) > 1e-6 || this.#q.angleTo(q) > 1e-3 || this.#e !== e) {
      this.#dePos.copy(this.groupe.position);
      this.#deQ.copy(this.groupe.quaternion);
      this.#deE = this.groupe.scale.x;
      this.#pos.copy(pos); this.#q.copy(q); this.#e = e;
      this.#t = 0; this.#duree = duree; this.#arc = arc; this.#retard = retard;
    }
  }

  /** Sous la lampe, une carte pâle brûlerait : on la teinte pour qu'elle reste lisible. */
  sousLaLampe(): void { this.#tonVoulu = 0.4; }

  get enVol(): boolean { return this.#t < 1; }

  animer(dt: number): void {
    if (this.#ton !== this.#tonVoulu) {
      this.#ton = Math.max(this.#tonVoulu, this.#ton - dt * 1.8);
      this.#face.color.setScalar(this.#ton);
    }
    // Une carte tenue devant vous ne doit pas assombrir la table.
    this.#tranche.castShadow = this.groupe.position.z < 0.7;
    if (this.#t >= 1) return;
    if (this.#retard > 0) { this.#retard -= dt; return; }
    this.#t = Math.min(1, this.#t + dt / this.#duree);
    const k = 1 - (1 - this.#t) ** 3;
    this.groupe.position.lerpVectors(this.#dePos, this.#pos, k);
    this.groupe.position.y += Math.sin(k * Math.PI) * this.#arc;
    this.groupe.quaternion.slerpQuaternions(this.#deQ, this.#q, k);
    this.groupe.scale.setScalar(this.#deE + (this.#e - this.#deE) * k);
  }

  liberer(): void {
    this.groupe.removeFromParent();
    this.#face.dispose();
  }
}

interface Actions {
  surCarte: () => void;
  surEtoile: () => void;
  /** Bord droit de la colonne de texte de l'accueil et de la fin, en pixels. */
  bordTexte: () => number;
}

export function creerScene(hote: HTMLElement, actions: Actions): SceneDeJeu {
  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rendu = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  rendu.toneMapping = ACESFilmicToneMapping;
  rendu.toneMappingExposure = 1.05;
  rendu.shadowMap.enabled = true;
  rendu.shadowMap.type = PCFShadowMap;
  let densite = Math.min(devicePixelRatio, 2);
  rendu.setPixelRatio(densite);
  hote.append(rendu.domElement);

  const scene = new Scene();
  scene.background = new Color('#0a131c');
  scene.fog = new FogExp2('#0b1620', 0.028);
  const pmrem = new PMREMGenerator(rendu);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.16;
  pmrem.dispose();
  const ambiance = new HemisphereLight('#7d9fb8', '#2b1c12', 0.45);
  scene.add(ambiance);

  const appoint = new PointLight('#cfe0ea', 5, 5, 1.4);
  appoint.position.set(0, 3.1, 5.4);
  scene.add(appoint);

  const decor = new Decor(scene);
  decor.bougies.slice(0, VIES_DEPART).forEach((b) => b.regler(true));
  const robot = new RobotEnScene(REPOS_DROITE, REPOS_GAUCHE);
  scene.add(robot.groupe);

  const dos = new MeshStandardMaterial({ map: dosDeCarte(), roughness: 0.6 });
  const tranche = new MeshStandardMaterial({ color: '#ded9ca', roughness: 0.7 });
  let main: Carte[] = [];
  let siennes: Carte[] = [];
  let pile: Carte[] = [];
  let parties: Carte[] = [];
  let mancheAffichee = 0;
  const etoiles: Mesh[] = [];
  let etoileLancee: { m: Mesh; t: number } | null = null;
  let suivie: Carte | null = null;
  /** Carte posée trop tôt, montrée à côté de celles qu'elle a devancées. */
  let accusee: Carte | null = null;
  let survol = false;
  let jouable = false;

  const camera = new PerspectiveCamera(42, 1, 0.1, 60);
  const oeil = new Vector3();
  const vise = new Vector3();
  const oeilVoulu = new Vector3();
  const viseVoulu = new Vector3();
  const viesVoulues = new Vector3();
  let plan: Plan = 'accueil';
  let portrait = false;
  const cadre = { zoom: 1, decalage: 0 };
  const cadreVoulu = { zoom: 1, decalage: 0 };
  const souris = new Vector2();
  const pointeur = new Vector2(9, 9);

  function cadrer(): void {
    const l = hote.clientWidth || 1;
    const h = hote.clientHeight || 1;
    rendu.setSize(l, h);
    camera.aspect = l / h;
    portrait = l / h < 0.85;
    camera.fov = portrait ? 56 : champ(l, h);
    choisirPlan();
  }

  function choisirPlan(): void {
    viesVoulues.set(0, 0, 0);
    Object.assign(cadreVoulu, { zoom: 1, decalage: 0 });
    if (plan !== 'table' && !portrait) {
      viesVoulues.copy(BOUGIES_SERREES);
      oeilVoulu.copy(VUES[plan].oeil);
      viseVoulu.copy(VUES[plan].vise);
      Object.assign(cadreVoulu, cadrerSujet(plan, hote.clientWidth || 1, hote.clientHeight || 1, actions.bordTexte()));
    } else if (plan === 'accueil') {
      oeilVoulu.set(0, 3.1, 6.4);
      viseVoulu.set(-0.3, 0.6, -4.2);
    } else if (plan === 'fin') {
      oeilVoulu.set(0, 3.0, 6.6);
      viseVoulu.set(0, -1.6, -5);
    } else {
      oeilVoulu.set(0, portrait ? 4.5 : 3.75, portrait ? 7.7 : 7.0);
      viseVoulu.set(0, portrait ? 0.9 : 1.08, -1.2);
    }
  }

  /** Largeur libre pour la main : tout l'écran sur un téléphone, l'espace entre la consigne et les boutons sinon. */
  function largeurMain(): number {
    const [l, h] = [hote.clientWidth || 1, hote.clientHeight || 1];
    const distance = Math.hypot(oeilVoulu.y - 0.95, oeilVoulu.z - 3);
    const parUnite = h / 2 / Math.tan((camera.fov * Math.PI) / 360) / distance;
    return portrait ? (l - 36) / parUnite : Math.min(5.8, Math.max(2.6, (l - 2 * (l < 1000 ? 215 : 285)) / parUnite));
  }
  function placeMain(i: number, n: number): [Vector3, Quaternion, number] {
    // La carte à poser garde sa taille ; les suivantes rétrécissent plutôt que de se cacher ou de sortir de l'écran.
    const grande = portrait ? Math.max(0.68, 0.95 - Math.max(0, n - 3) * 0.055) : 0.8;
    const pas = Math.min(0.78, (largeurMain() - grande) / Math.max(1, n - 1));
    const petite = Math.min(grande, pas / 0.86);
    const total = grande + (n - 1) * pas;
    const premiere = i === 0;
    const echelle = premiere ? grande : petite;
    const x = premiere ? (grande - total) / 2 : (grande - total) / 2 + (grande + petite) / 2 - petite + i * pas;
    const leve = premiere && jouable ? (survol ? 0.34 : 0.2) : 0;
    const z = (portrait ? 3.3 : 2.95) - i * 0.022 + (premiere ? 0.05 : 0);
    const y = (portrait ? 0.86 : 0.98) - Math.abs(x) * 0.045 + leve - (premiere ? 0 : (grande - petite) * CH * 0.1);
    return [new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(-0.36, 0, -x * 0.035)), echelle];
  }

  function placeSienne(i: number, n: number): [Vector3, Quaternion, number] {
    const k = i - (n - 1) / 2;
    const a = Math.min(0.2, 1.1 / Math.max(1, n));
    return [
      new Vector3(EVENTAIL.x + k * 0.17, EVENTAIL.y - Math.abs(k * a) * 0.18, EVENTAIL.z - i * 0.02),
      new Quaternion().setFromEuler(new Euler(0.12, Math.PI - 0.12, k * a)), 0.72,
    ];
  }

  function placePile(i: number): [Vector3, Quaternion, number] {
    const d = ((i * 0.618) % 1 - 0.5) * 0.16;
    const n = new Vector3(0, 0, 1).applyQuaternion(Q_PILE);
    return [PILE.clone().addScaledVector(n, i * 0.02 + 0.02).add(new Vector3(d * 0.4, 0, 0)), Q_PILE.clone().multiply(new Quaternion().setFromEuler(new Euler(0, 0, d))), 1.18];
  }

  const PIOCHE = new Vector3(4.2, 0.25, -0.6);
  function neuve(): Carte {
    const c = new Carte(dos, tranche);
    c.placer(PIOCHE, new Quaternion().setFromEuler(new Euler(Math.PI / 2, 0, 0)), 0.9);
    scene.add(c.groupe);
    return c;
  }

  function jeter(c: Carte, i: number, n: number, retard = 0): void {
    c.vers(new Vector3(3.1 + i * 0.22 - n * 0.05, 0.05 + parties.length * 0.004, 0.25 + i * 0.12), new Quaternion().setFromEuler(new Euler(-Math.PI / 2, 0, 0.35 + i * 0.3)), 0.8, 0.7, 0.7, retard);
    c.sousLaLampe();
    parties.push(c);
  }

  function ranger(duree = 0.32): void {
    main.forEach((c, i) => { if (!c.enVol || duree < 0.3) c.vers(...placeMain(i, main.length), duree); });
    siennes.forEach((c, i) => { if (!c.enVol) c.vers(...placeSienne(i, siennes.length), duree); });
  }

  function vider(): void {
    for (const c of [...main, ...siennes, ...pile, ...parties]) c.liberer();
    main = []; siennes = []; pile = []; parties = [];
    suivie = accusee = null;
  }

  /** Cartes montrées côte à côte au-dessus du pupitre. */
  function exposer(cartes: Carte[]): void {
    const n = cartes.length;
    const pas = Math.min(0.92, (portrait ? 3 : 5) / n);
    cartes.forEach((c, i) => c.vers(new Vector3((i - (n - 1) / 2) * pas, 1.72, 0.9 - i * 0.012), new Quaternion().setFromEuler(new Euler(-0.28, 0, 0)), Math.min(0.84, pas * 0.95), 0.45, 0.2, c === accusee ? 0 : 0.2 + i * 0.06));
  }

  function reglerObjets(vue: Vue): void {
    decor.lampeAllumee = vue.nuit === 'claire' || vue.phase === 'gagnee';
    decor.bougies.forEach((b, i) => b.regler(i < vue.vies));
    while (etoiles.length < vue.etoiles) {
      const m = etoileDeMetal();
      scene.add(m);
      etoiles.push(m);
    }
    while (etoiles.length > vue.etoiles) etoiles.pop()!.removeFromParent();
    etoiles.forEach((m, i) => {
      m.position.set(3.45 + (i % 2) * 0.85, 0.04, -1.35 - Math.floor(i / 2) * 0.8);
      m.rotation.set(-Math.PI / 2, 0, i * 0.7 + 0.2);
    });
  }

  let nuit = 0;
  let nuitVoulue = 0;

  const api: SceneDeJeu = {
    plan(p) {
      if (p === 'accueil' && plan !== 'accueil') etaler();
      // Les cartes jamais jouées quittent la main.
      if (p === 'fin') robot.attend = false;
      if (p === 'fin') main.splice(0).forEach((c, i) => jeter(c, i, 0));
      plan = p;
      choisirPlan();
    },
    synchroniser(vue) {
      jouable = vue.phase === 'manche' && !vue.enPause && vue.main.length > 0;
      reglerObjets(vue);
      robot.attend = vue.phase === 'manche' && !vue.enPause;
      if (accusee && vue.phase !== 'arret') {
        accusee.vers(...placePile(pile.indexOf(accusee)), 0.35, 0.2);
        accusee = null;
      }
      nuitVoulue = vue.phase === 'gagnee' ? 1 : Math.max(0, vue.manche - 1) / MAX_MANCHES * 0.82;
      if (vue.manche !== mancheAffichee || (vue.phase === 'avant' && !main.length)) {
        mancheAffichee = vue.manche;
        vider();
        for (let i = 0; i < vue.main.length; i++) {
          const c = neuve();
          c.montrer(vue.main[i]);
          main.push(c);
          c.vers(...placeMain(i, vue.main.length), 0.62, 0.9, i * 0.09);
          const s = neuve();
          siennes.push(s);
          s.vers(...placeSienne(i, vue.main.length), 0.62, 0.7, i * 0.09 + 0.05);
        }
        robot.fixer(0.85, 0.6, 1.6);
        return;
      }
      ranger();
    },
    posee(qui, carte, retard = 0) {
      const c = (qui === 'vous' ? main : siennes).shift();
      if (!c) return;
      if (qui === 'robot') { c.montrer(carte); suivie = c; }
      c.vers(...placePile(pile.length), 0.38, 0.55, retard + (qui === 'vous' ? 0 : 0.03));
      c.sousLaLampe();
      pile.push(c);
      robot.fixer(0, 0.85, 0.9 + retard);
      ranger();
    },
    juste() {
      decor.onde();
      robot.ressentir('soulage', 1.5);
    },
    fautive(faute, qui) {
      const cartes = qui === 'vous' ? main.splice(0, faute.oubliees.length) : siennes.splice(0, faute.oubliees.length);
      // Les cartes oubliées se montrent dans l'ordre, puis celle qui les a devancées.
      cartes.forEach((c, i) => {
        c.montrer(faute.oubliees[i]);
        parties.push(c);
        c.retirer = true;
      });
      accusee = pile.at(-1) ?? null;
      exposer(accusee ? [...cartes, accusee] : cartes);
      decor.vaciller();
      robot.fixer(0, 0.75, 2.6);
      robot.ressentir('desole', 2.6);
      ranger();
    },
    etoile(e) {
      const montrees: Carte[] = [];
      if (e.vous !== null && main.length) montrees.push(main.shift()!);
      if (e.robot !== null && siennes.length) { const c = siennes.shift()!; c.montrer(e.robot); montrees.push(c); }
      exposer(montrees);
      montrees.forEach((c) => {
        parties.push(c);
        c.retirer = true;
      });
      const m = etoileDeMetal();
      m.position.set(3.4, 0.3, 0.4);
      scene.add(m);
      etoileLancee = { m, t: 0 };
      robot.ressentir('surpris', 1.4);
      ranger();
    },
    humeur(h) { robot.ressentir(h, plan === 'fin' ? 600 : 2.4); },
    detruire() {
      vivant = false;
      observateur.disconnect();
      removeEventListener('pointermove', bouge);
      vider();
      rendu.dispose();
      rendu.domElement.remove();
    },
  };

  const rayon = new Raycaster();
  function touche(objets: Group[] | Mesh[]): boolean {
    rayon.setFromCamera(pointeur, camera);
    return rayon.intersectObjects(objets, true).length > 0;
  }
  function viser(e: PointerEvent): void {
    const r = rendu.domElement.getBoundingClientRect();
    pointeur.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
  }
  function bouge(e: PointerEvent): void {
    viser(e);
    if (e.pointerType === 'mouse') souris.copy(pointeur);
    const avant = survol;
    survol = plan === 'table' && jouable && main.length > 0 && touche([main[0].groupe]);
    rendu.domElement.style.cursor = survol || (jouable && etoiles.length > 0 && touche(etoiles)) ? 'pointer' : '';
    if (avant !== survol) ranger(0.16);
  }
  addEventListener('pointermove', bouge);
  rendu.domElement.addEventListener('pointerdown', (e) => {
    if (plan !== 'table') return;
    viser(e);
    if (main.length && touche(main.map((c) => c.groupe))) actions.surCarte();
    else if (etoiles.length && touche(etoiles)) actions.surEtoile();
  });

  /** À l'accueil, une partie semble déjà commencée. */
  function etaler(): void {
    vider();
    mancheAffichee = 0;
    for (const n of [9, 16, 27]) {
      const c = neuve();
      c.montrer(n);
      c.sousLaLampe();
      c.placer(...placePile(pile.length));
      pile.push(c);
    }
    for (let i = 0; i < 4; i++) {
      const c = neuve();
      c.placer(...placeSienne(i, 4));
      siennes.push(c);
    }
    decor.bougies.forEach((b, i) => b.regler(i < VIES_DEPART));
    nuitVoulue = 0;
    robot.ressentir('calme', 0);
    robot.attend = true;
    robot.fixer(0, 0.1, 2.5);
    decor.lampeAllumee = true;
  }
  etaler();

  const observateur = new ResizeObserver(cadrer);
  observateur.observe(hote);
  cadrer();
  oeil.copy(oeilVoulu);
  vise.copy(viseVoulu);
  decor.vies.position.copy(viesVoulues);
  Object.assign(cadre, cadreVoulu);

  let vivant = true;
  let avant = performance.now();
  let t = 0;
  let lentes = 0;
  function boucle(maintenant: number): void {
    if (!vivant) return;
    requestAnimationFrame(boucle);
    const reel = (maintenant - avant) / 1000;
    avant = maintenant;
    const dt = Math.min(0.05, Math.max(0, reel));
    t += dt;
    // Machine lente : on baisse la définition, puis on retire les ombres.
    lentes = reel > 0.034 && reel < 0.5 ? lentes + 1 : Math.max(0, lentes - 1);
    if (lentes > 45) {
      lentes = 0;
      if (densite > 0.8) { densite = Math.max(0.75, densite * 0.75); rendu.setPixelRatio(densite); cadrer(); }
      else if (decor.spot.castShadow) decor.spot.castShadow = false;
    }
    nuit += (nuitVoulue - nuit) * (1 - Math.exp(-(calme ? 50 : 0.9) * dt));
    decor.animer(dt, t, nuit, calme);
    const jour = Math.max(0, (nuit - 0.82) / 0.18);
    ambiance.intensity = 0.45 + jour * 1.5;
    ambiance.color.set('#7d9fb8').lerp(AUBE, jour);
    for (const c of [...main, ...siennes, ...pile, ...parties]) c.animer(dt);
    for (const c of parties.filter((x) => x.retirer && !x.enVol)) {
      c.groupe.userData.vu = (c.groupe.userData.vu ?? 0) + dt;
      if (c.groupe.userData.vu > 1.9) { c.retirer = false; parties.splice(parties.indexOf(c), 1); jeter(c, parties.length % 5, 1); }
    }
    if (etoileLancee) {
      const e = etoileLancee;
      e.t += dt / 0.9;
      const k = Math.min(1, e.t);
      e.m.position.set(3.4 - 3.4 * k, 0.3 + Math.sin(k * Math.PI) * 2.9 + k * 0.9, 0.4 - k * 0.6);
      e.m.rotation.set(0.3, 0.2, k * 16);
      e.m.scale.setScalar(1 + k * 0.8 * (k < 0.85 ? 1 : (1 - k) / 0.15));
      if (k === 1) { e.m.removeFromParent(); etoileLancee = null; }
    }
    // La main droite accompagne la carte, puis revient au repos.
    if (suivie?.enVol) {
      robot.droite.cible.copy(suivie.groupe.position).add(new Vector3(-0.25, 0.12, -0.75));
      robot.droite.bouger(dt, 22);
    } else {
      suivie = null;
      robot.droite.cible.copy(REPOS_DROITE);
      robot.droite.bouger(dt, 4.5);
    }
    robot.gauche.bouger(dt, 6);
    robot.animer(dt, calme);
    const k = calme ? 1 : 1 - Math.exp(-2.6 * dt);
    oeil.lerp(oeilVoulu, k);
    vise.lerp(viseVoulu, k);
    decor.vies.position.lerp(viesVoulues, k);
    cadre.zoom += (cadreVoulu.zoom - cadre.zoom) * k;
    cadre.decalage += (cadreVoulu.decalage - cadre.decalage) * k;
    camera.zoom = cadre.zoom;
    const { clientWidth: l, clientHeight: h } = hote;
    camera.setViewOffset(l || 1, h || 1, -cadre.decalage, 0, l || 1, h || 1);
    const p = calme || portrait ? 0 : 1;
    camera.position.set(oeil.x + souris.x * 0.2 * p, oeil.y + souris.y * 0.1 * p, oeil.z);
    camera.lookAt(vise);
    rendu.render(scene, camera);
  }
  requestAnimationFrame(boucle);
  return api;
}
