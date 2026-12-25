// La pièce : table, lampe, fenêtre sur la mer, bougies (les vies) et étoiles.
import {
  AdditiveBlending, BoxGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, LatheGeometry, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, PointLight, RingGeometry, ShaderMaterial, Shape, SphereGeometry, SpotLight, Sprite,
  SpriteMaterial, TorusGeometry, Vector2, Vector3, type Scene, type Texture,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { bois, halo } from './textures';

const laiton = new MeshStandardMaterial({ color: '#a8834a', roughness: 0.38, metalness: 0.85 });

export class Fenetre {
  readonly uniforms = { temps: { value: 0 }, nuit: { value: 0 } };
  constructor(scene: Scene) {
    const vitre = new Mesh(new CircleGeometry(2.35, 72), new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: 'varying vec2 p; void main(){ p = position.xy / 2.35; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `
        varying vec2 p; uniform float temps, nuit;
        float h(vec2 v){ return fract(sin(dot(v, vec2(127.1, 311.7))) * 43758.5453); }
        float bruit(vec2 v){ vec2 i = floor(v), f = fract(v); f = f*f*(3.-2.*f);
          return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        void main(){
          float jour = smoothstep(.72, 1., nuit);
          float aube = smoothstep(.45, .92, nuit);
          vec3 haut = mix(vec3(.012,.03,.075), vec3(.20,.36,.50), aube);
          vec3 bas = mix(vec3(.045,.12,.21), vec3(.86,.58,.40), aube);
          bas = mix(bas, vec3(.98,.80,.55), jour);
          float horizon = -.18;
          float u = clamp((p.y - horizon) / 1.1, 0., 1.);
          vec3 c = mix(bas, haut, pow(u, .62));
          vec2 g = p * 26.; vec2 cel = floor(g); float s = h(cel);
          float et = smoothstep(.16, .0, length(fract(g) - .5 - (vec2(h(cel+3.), h(cel+7.)) - .5) * .5));
          c += et * step(.86, s) * (.55 + .45 * sin(temps * (1. + s * 2.) + s * 40.)) * (1. - aube) * smoothstep(0., .25, u);
          vec2 lune = vec2(.36 - nuit * .75, .52 - nuit * .28);
          float dl = length(p - lune);
          c += (1. - aube) * (smoothstep(.115, .105, dl) * vec3(.70,.74,.72) + .16 * exp(-dl * 5.) * vec3(.6,.75,.9));
          vec2 sol = vec2(-.12, horizon - .16 + jour * .34);
          float ds = length(p - sol);
          c += aube * exp(-ds * 3.2) * vec3(.55,.32,.14) * (.4 + jour);
          c = mix(c, vec3(1.,.93,.74), jour * smoothstep(.175, .165, ds));
          float nu = bruit(vec2(p.x * 2.4 + temps * .012, p.y * 9.)) * bruit(vec2(p.x * 5. - temps * .01, p.y * 16. + 4.));
          c = mix(c, mix(vec3(.05,.09,.15), vec3(.95,.70,.58), aube), smoothstep(.3, .62, nu) * .42 * smoothstep(0., .3, u));
          if (p.y < horizon) {
            float d = (horizon - p.y);
            float v = bruit(vec2(p.x * 9. / (d + .12), 3.2 / (d + .05) + temps * .55));
            vec3 mer = mix(vec3(.012,.035,.07), vec3(.22,.36,.42), aube);
            float ax = mix(lune.x, sol.x, aube);
            float r = exp(-abs(p.x - ax) * (7. - d * 4.)) * smoothstep(.52, .8, v);
            c = mix(mer + v * .035, mix(vec3(.62,.72,.78), vec3(1.,.80,.52), aube), r * .8);
            c = mix(c, bas, exp(-d * 26.) * .5);
          }
          c *= 1. - .5 * smoothstep(.72, 1., length(p));
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`,
    }));
    vitre.position.set(-3.35, 3.15, -7.4);
    const cadre = new Mesh(new TorusGeometry(2.42, 0.2, 20, 80), laiton);
    cadre.position.copy(vitre.position).add(new Vector3(0, 0, 0.05));
    scene.add(vitre, cadre);
    const barreau = new MeshStandardMaterial({ color: '#3b3226', roughness: 0.6, metalness: 0.5 });
    for (const r of [0, Math.PI / 2]) {
      const b = new Mesh(new BoxGeometry(4.7, 0.085, 0.09), barreau);
      b.position.copy(cadre.position);
      b.rotation.z = r;
      scene.add(b);
    }
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const boulon = new Mesh(new SphereGeometry(0.06, 10, 8), laiton);
      boulon.position.copy(cadre.position).add(new Vector3(Math.cos(a) * 2.42, Math.sin(a) * 2.42, 0.2));
      scene.add(boulon);
    }
  }
}

function flamme(texture: Texture, taille: number, couleur: string): Sprite {
  const s = new Sprite(new SpriteMaterial({ map: texture, color: couleur, blending: AdditiveBlending, depthWrite: false, transparent: true }));
  s.scale.setScalar(taille);
  return s;
}

export class Bougie {
  readonly groupe = new Group();
  allumee = false;
  #feu: Mesh;
  #lueur: Sprite;
  #fumee: Sprite[] = [];
  #force = 0;
  #depuis = 99;
  #phase: number;
  constructor(texture: Texture, x: number, z: number, hauteur: number, phase: number) {
    this.#phase = phase;
    const cire = new MeshStandardMaterial({ color: '#d9d2bd', roughness: 0.65, emissive: '#5a3512', emissiveIntensity: 0.25 });
    const corps = new Mesh(new CylinderGeometry(0.17, 0.185, hauteur, 24), cire);
    corps.position.y = hauteur / 2 + 0.06;
    const coupelle = new Mesh(new LatheGeometry([new Vector2(0, 0), new Vector2(0.3, 0), new Vector2(0.36, 0.09), new Vector2(0.33, 0.09), new Vector2(0.27, 0.035), new Vector2(0, 0.035)], 30), laiton);
    const meche = new Mesh(new CylinderGeometry(0.012, 0.012, 0.09, 6), new MeshBasicMaterial({ color: '#17120e' }));
    meche.position.y = hauteur + 0.1;
    this.#feu = new Mesh(new SphereGeometry(0.075, 14, 14), new MeshBasicMaterial({ color: '#ffd58a', toneMapped: false }));
    this.#feu.position.y = hauteur + 0.22;
    this.#lueur = flamme(texture, 1.25, '#ff9c43');
    this.#lueur.position.y = hauteur + 0.22;
    for (const m of [corps, coupelle]) m.castShadow = m.receiveShadow = true;
    this.groupe.add(corps, coupelle, meche, this.#feu, this.#lueur);
    for (let i = 0; i < 4; i++) {
      const f = new Sprite(new SpriteMaterial({ map: texture, color: '#9fb0b5', transparent: true, opacity: 0, depthWrite: false }));
      f.position.y = hauteur + 0.2;
      this.#fumee.push(f);
      this.groupe.add(f);
    }
    this.groupe.position.set(x, 0, z);
    this.groupe.visible = false;
    this.groupe.userData.hauteur = hauteur;
  }

  regler(allumee: boolean): void {
    if (this.allumee && !allumee) this.#depuis = 0;
    this.allumee = allumee;
    // Une bougie pas encore gagnée n'est pas sur la table.
    if (allumee) this.groupe.visible = true;
  }

  animer(dt: number, t: number): number {
    this.#force += ((this.allumee ? 1 : 0) - this.#force) * (1 - Math.exp(-(this.allumee ? 5 : 16) * dt));
    this.#depuis += dt;
    const v = 1 + Math.sin(t * 9 + this.#phase) * 0.06 + Math.sin(t * 23 + this.#phase * 3) * 0.04;
    this.#feu.visible = this.#force > 0.03;
    this.#feu.scale.set(this.#force, this.#force * 1.9 * v, this.#force);
    this.#lueur.material.opacity = this.#force * 0.75 * v;
    const haut = this.groupe.userData.hauteur as number;
    this.#fumee.forEach((f, i) => {
      const a = this.#depuis - i * 0.22;
      const vie = a > 0 && a < 2.4 ? 1 - a / 2.4 : 0;
      f.material.opacity = vie * 0.2;
      f.position.set(Math.sin(a * 2.4 + i) * 0.09 * a, haut + 0.2 + a * 0.62, 0);
      f.scale.setScalar(0.2 + a * 0.34);
    });
    return this.#force * v;
  }
}

export function etoileDeMetal(): Mesh {
  const s = new Shape();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 ? 0.13 : 0.36;
    const a = (i / 8) * Math.PI * 2 + Math.PI / 2;
    s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  const m = new Mesh(new ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 2 }),
    new MeshStandardMaterial({ color: '#c3ccd0', roughness: 0.25, metalness: 0.95 }));
  m.castShadow = true;
  return m;
}

export class Decor {
  readonly fenetre: Fenetre;
  readonly bougies: Bougie[] = [];
  /** Les bougies ensemble : elles changent de place selon le cadrage. */
  readonly vies = new Group();
  readonly lampe = new Group();
  readonly spot: SpotLight;
  #feu: PointLight;
  #dehors: SpotLight;
  #halo = halo();
  #ampoule: MeshBasicMaterial;
  #lueurLampe: Sprite;
  #ronds: MeshStandardMaterial[] = [];
  #onde = 9;
  #creux = 9;
  #lampe = 1;
  /** Nuit noire : la lampe reste éteinte. */
  lampeAllumee = true;

  constructor(scene: Scene) {
    this.fenetre = new Fenetre(scene);
    const mur = bois(1024, 1024, 9, [44, 62, 78], 3);
    mur.rotation = Math.PI / 2;
    mur.repeat.set(1.5, 1.5);
    const fond = new Mesh(new PlaneGeometry(26, 15), new MeshStandardMaterial({ map: mur, roughness: 0.85 }));
    fond.position.set(0, 4, -7.6);
    fond.receiveShadow = true;
    const plinthe = new Mesh(new BoxGeometry(26, 0.22, 0.2), new MeshStandardMaterial({ color: '#26333d', roughness: 0.7 }));
    plinthe.position.set(0, 0.35, -7.45);
    scene.add(fond, plinthe);

    const plateau = new Mesh(new RoundedBoxGeometry(11.5, 0.34, 6.9, 4, 0.12), new MeshStandardMaterial({ map: bois(2048, 1024, 6, [78, 60, 48]), roughness: 0.5, metalness: 0.02 }));
    plateau.position.set(0, -0.17, 0.2);
    plateau.receiveShadow = true;
    scene.add(plateau);
    // Ronds gravés autour de la pile, comme au dos des cartes.
    for (const r of [1.35, 1.62, 1.95, 2.35]) {
      const gravure = new MeshStandardMaterial({ color: '#2a1a12', roughness: 0.9, transparent: true, opacity: 0.55, side: DoubleSide, emissive: '#ffb45e', emissiveIntensity: 0 });
      this.#ronds.push(gravure);
      const a = new Mesh(new RingGeometry(r, r + 0.028, 96), gravure);
      a.rotation.x = -Math.PI / 2;
      a.position.set(0, 0.004, -0.55);
      a.receiveShadow = true;
      scene.add(a);
    }
    // Pupitre incliné : la dernière carte posée se lit de votre place.
    const pupitre = new Mesh(new RoundedBoxGeometry(1.75, 0.12, 2.2, 3, 0.05), new MeshStandardMaterial({ color: '#221a16', roughness: 0.6 }));
    pupitre.position.set(0, 0.52, -0.62);
    pupitre.rotation.x = 0.5;
    const pied = new Mesh(new RoundedBoxGeometry(1.2, 0.75, 0.24, 3, 0.05), new MeshStandardMaterial({ color: '#2d2019', roughness: 0.6 }));
    pied.position.set(0, 0.36, -1.15);
    const rebord = new Mesh(new RoundedBoxGeometry(1.75, 0.12, 0.1, 3, 0.03), laiton);
    rebord.position.set(0, 0.12, 0.38);
    for (const m of [pupitre, pied, rebord]) { m.castShadow = m.receiveShadow = true; scene.add(m); }

    // Lampe en tôle émaillée
    const tole = new MeshStandardMaterial({ color: '#2e4a55', roughness: 0.4, metalness: 0.35, side: DoubleSide });
    const abatjour = new Mesh(new ConeGeometry(1.05, 0.62, 48, 1, true), tole);
    const bague = new Mesh(new TorusGeometry(1.05, 0.03, 10, 60), laiton);
    bague.rotation.x = Math.PI / 2;
    bague.position.y = -0.31;
    const fil = new Mesh(new CylinderGeometry(0.018, 0.018, 5, 6), new MeshBasicMaterial({ color: '#0c1114' }));
    fil.position.y = 2.7;
    this.#ampoule = new MeshBasicMaterial({ color: '#ffe3ae', toneMapped: false });
    const ampoule = new Mesh(new SphereGeometry(0.17, 20, 16), this.#ampoule);
    ampoule.position.y = -0.2;
    const lueur = this.#lueurLampe = flamme(this.#halo, 3.4, '#ffb765');
    lueur.material.opacity = 0.34;
    lueur.position.y = -0.3;
    this.spot = new SpotLight('#ffd9ae', 135, 16, 0.92, 0.75, 1.7);
    this.spot.position.y = -0.1;
    this.spot.target.position.set(0, -4.6, 0.25);
    this.spot.castShadow = true;
    this.spot.shadow.mapSize.set(1024, 1024);
    this.spot.shadow.camera.near = 0.6;
    this.spot.shadow.camera.far = 11;
    this.spot.shadow.bias = -0.0006;
    this.spot.shadow.normalBias = 0.02;
    this.spot.shadow.radius = 5;
    this.lampe.add(abatjour, bague, fil, ampoule, lueur, this.spot, this.spot.target);
    this.lampe.position.set(0, 4.75, -1.0);
    scene.add(this.lampe);

    this.#feu = new PointLight('#ff9d4d', 0, 7, 1.8);
    this.#feu.position.set(-3.8, 1.35, -1.0);
    // Clarté qui entre par la fenêtre
    this.#dehors = new SpotLight('#7fb0d8', 60, 22, 0.75, 0.9, 1.4);
    this.#dehors.position.set(-4.6, 4.6, -7.0);
    this.#dehors.target.position.set(0.6, 1.2, -2.4);
    scene.add(this.#dehors, this.#dehors.target);

    const places: [number, number, number][] = [[-3.55, -0.85, 0.95], [-4.25, -1.4, 1.3], [-3.35, -1.75, 0.62], [-4.35, -0.35, 0.55], [-2.85, -1.2, 0.42]];
    places.forEach(([x, z, h], i) => {
      const b = new Bougie(this.#halo, x, z, h, i * 1.7);
      this.bougies.push(b);
      this.vies.add(b.groupe);
    });
    this.vies.add(this.#feu);
    scene.add(this.vies);
  }

  /** Deux cartes se suivent : les ronds gravés s'éclairent du centre vers le bord. */
  onde(): void { this.#onde = 0; }

  /** Une faute : la lampe faiblit un instant. */
  vaciller(): void { this.#creux = 0; }

  /** nuit : 0 à 22 h, 1 au lever du soleil. */
  animer(dt: number, t: number, nuit: number, calme: boolean): void {
    this.fenetre.uniforms.temps.value = calme ? 0 : t;
    this.fenetre.uniforms.nuit.value = nuit;
    const feu = this.bougies.reduce((s, b) => s + b.animer(dt, calme ? 0 : t), 0);
    this.#feu.intensity = feu * (5.5 + 7 * (1 - this.#lampe));
    if (!calme) this.lampe.rotation.set(Math.sin(t * 0.7) * 0.012, 0, Math.sin(t * 0.53) * 0.018);
    const jour = Math.max(0, (nuit - 0.6) / 0.4);
    this.#dehors.color.set('#6fa3d0').lerp(new Color('#ffb877'), Math.min(1, jour * 1.3));
    this.#dehors.intensity = 55 + jour * 330;
    this.#onde += dt;
    this.#ronds.forEach((m, i) => {
      const a = this.#onde - 0.25 - i * 0.16;
      const e = a > 0 && a < 1.3 ? Math.sin((a / 1.3) * Math.PI) : 0;
      m.emissiveIntensity = e * 2.2;
      m.opacity = 0.55 + e * 0.45;
    });
    this.#creux += dt;
    const creux = this.#creux < 2.6 ? 1 - 0.62 * Math.sin(Math.PI * Math.min(1, this.#creux / 2.6) ** 0.45) : 1;
    this.#lampe += ((this.lampeAllumee ? 1 : 0) - this.#lampe) * (1 - Math.exp(-(calme ? 50 : 2.4) * dt));
    const lampe = this.#lampe * creux;
    this.#ampoule.color.set('#ffe3ae').multiplyScalar(0.05 + 0.95 * lampe);
    this.#lueurLampe.material.opacity = 0.34 * lampe;
    // Lampe éteinte, il reste assez de lumière pour lire la table.
    this.spot.intensity = (135 - jour * 45) * (0.1 + 0.9 * lampe);
  }
}
