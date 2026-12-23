import { describe, expect, it } from 'vitest';
import { ECHELLE, Partie, rythmeMoyen, type Pose } from '../src/partie';
import { distribuer, gainDeLaManche, MAX_CARTES, MAX_MANCHES, premiereCarteMalPlacee, tirer } from '../src/regles';
import { delaiDuRobot } from '../src/robot';
import exemples from './delais-python.json';

function hasardFixe(graine: number) {
  let x = graine;
  return () => (x = (x * 16807) % 2147483647) / 2147483647;
}

// Mêmes cas que mind/tests/test_serveur.c.
describe('règles', () => {
  it('distribue des cartes toutes différentes entre 1 et 50', () => {
    const paquet = tirer(MAX_CARTES, hasardFixe(1234));
    expect([...paquet].sort((a, b) => a - b)).toEqual(Array.from({ length: MAX_CARTES }, (_, i) => i + 1));
  });

  it('trouve la première carte posée trop tôt', () => {
    expect(premiereCarteMalPlacee([3, 10, 42, 50])).toBe(0);
    expect(premiereCarteMalPlacee([3, 42, 10, 50])).toBe(42);
    expect(premiereCarteMalPlacee([30, 20, 10])).toBe(30);
    expect(premiereCarteMalPlacee([7])).toBe(0);
    expect(premiereCarteMalPlacee([])).toBe(0);
  });

  it('donne n cartes à chacun à la manche n', () => {
    const [vous, robot] = distribuer(5, hasardFixe(9));
    expect(vous).toHaveLength(5);
    expect(new Set([...vous, ...robot]).size).toBe(10);
    expect(vous).toEqual([...vous].sort((a, b) => a - b));
  });
});

describe('robot', () => {
  it('attend exactement comme le modèle Python', () => {
    expect(exemples.length).toBeGreaterThanOrEqual(300);
    for (const [derniere, carte, delais, ecarts, n, attendu] of exemples) {
      expect(Math.abs(delaiDuRobot(carte - derniere, { delais, ecarts, n }) - attendu)).toBeLessThan(1e-3);
    }
  });
});

function partie(robot = delaiDuRobot, graine = 5) {
  let t = 0;
  const poses: Pose[] = [];
  const p = new Partie({ horloge: () => t, hasard: hasardFixe(graine), robot, surPose: (x) => poses.push(x) });
  return { p, poses, passer: (ms: number) => { t += ms; p.avancer(); } };
}

describe('partie', () => {
  it('est gagnée quand les deux joueurs gardent le même rythme', () => {
    const { p, poses, passer } = partie((ecart) => ecart);
    for (let m = 1; m <= MAX_MANCHES; m++) {
      p.distribuer();
      expect(p.vue().main).toHaveLength(m);
      p.lancer();
      for (let i = 0; i < 100000 && p.vue().phase === 'manche'; i++) {
        passer(5);
        const v = p.vue();
        if (v.phase !== 'manche') break;
        const ecart = v.main[0] - (v.poses.at(-1)?.carte ?? 0);
        if (v.ecoule >= ecart * ECHELLE) p.poser();
      }
      expect(p.vue().phase).toBe(m === MAX_MANCHES ? 'gagnee' : 'entre');
    }
    expect(p.reussies).toBe(MAX_MANCHES);
    expect(poses).toHaveLength(MAX_MANCHES * (MAX_MANCHES + 1));
    expect(rythmeMoyen(poses, 'vous')).toBeCloseTo(ECHELLE, 1);
  });

  it('retire une vie, défausse les cartes oubliées et continue', () => {
    // Le robot n'attend rien : il se trompe dès que vous avez une carte plus petite.
    const { p, passer } = partie(() => 0, 5);
    let fautes = 0;
    for (let m = 1; m <= MAX_MANCHES && p.vue().phase !== 'perdue'; m++) {
      p.distribuer();
      const vies = p.vue().vies;
      p.lancer();
      while (p.vue().phase === 'manche' || p.vue().phase === 'arret') {
        const avant = p.vue();
        passer(1);
        const v = p.vue();
        if (v.phase === 'arret') {
          fautes++;
          expect(v.vies).toBe(avant.vies - 1);
          expect(v.faute!.oubliees).toEqual(avant.main.filter((c) => c < v.faute!.pose.carte));
          expect(v.main).toEqual(avant.main.filter((c) => c > v.faute!.pose.carte));
          p.continuer();
        }
      }
      expect(p.vue().vies).toBeLessThanOrEqual(vies + 1);
    }
    expect(fautes).toBeGreaterThanOrEqual(3);
    expect(p.vue()).toMatchObject({ phase: 'perdue', vies: 0 });
    expect(p.fautes).toHaveLength(fautes);
  });

  it("défausse la plus petite carte de chacun quand on lance une étoile", () => {
    const { p, passer } = partie(() => 1000, 7);
    p.distribuer(); p.lancer(); p.poser(); p.continuer();
    p.distribuer(); p.lancer();
    const avant = p.vue();
    p.lancerEtoile();
    const v = p.vue();
    expect(v).toMatchObject({ phase: 'arret', etoiles: avant.etoiles - 1, cartesRobot: 1 });
    expect(v.main).toEqual(avant.main.slice(1));
    expect(v.niveau).toBeGreaterThan(0);
    passer(999999);
    expect(p.vue().phase).toBe('arret');
    p.continuer();
    expect(p.vue().phase).toBe('manche');
    p.lancerEtoile();
    expect(p.vue().etoiles).toBe(0);
    expect(p.vue().phase).toBe('manche');
  });

  it('donne une étoile aux manches 2 et 5, une vie aux manches 3 et 6', () => {
    expect([1, 2, 3, 4, 5, 6, 7].map(gainDeLaManche)).toEqual([null, 'etoile', 'vie', null, 'etoile', 'vie', null]);
  });

  it('ralentit le robot quand il est parti trop tôt', () => {
    const vu = { delais: 0, ecarts: 0, n: 0 };
    let t = 0;
    for (let graine = 1; graine < 30 && vu.n === 0; graine++) {
      const p = new Partie({ horloge: () => t, hasard: hasardFixe(graine), robot: () => 10, observations: vu });
      p.distribuer(); p.lancer(); t += 5000; p.avancer();
    }
    expect(vu.n).toBe(1);
    expect(vu.delais).toBeGreaterThan(0);
  });

  it('suspend le temps du robot pendant la pause', () => {
    const { p, poses, passer } = partie(() => 15);
    p.distribuer();
    p.lancer();
    passer(4000);
    p.mettreEnPause();
    passer(60000);
    p.poser();
    expect(poses).toHaveLength(0);
    p.reprendre();
    expect(p.vue().ecoule).toBe(4);
    passer(15 * ECHELLE * 1000 - 4001);
    expect(poses).toHaveLength(0);
    passer(2);
    expect(poses[0].qui).toBe('robot');
  });

  it('ne laisse rien voir du délai choisi par le robot', () => {
    // Deux robots qui attendront 6 s et 40 s : la vue donnée à l'affichage reste identique.
    const a = partie(() => 6);
    const b = partie(() => 40);
    for (const x of [a, b]) { x.p.distribuer(); x.p.lancer(); }
    for (let t = 0; t < 2300; t += 100) {
      a.passer(100);
      b.passer(100);
      expect(a.p.vue()).toEqual(b.p.vue());
      expect(a.poses).toHaveLength(0);
    }
    expect(Object.keys(a.p)).toEqual(Object.keys(b.p));
    expect(JSON.stringify(a.p)).toBe(JSON.stringify(b.p));
  });
});
