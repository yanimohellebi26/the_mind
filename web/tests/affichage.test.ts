// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import html from '../index.html?raw';
import { monter } from '../src/jeu';
import { distribuer } from '../src/regles';
import type { SceneDeJeu } from '../src/scene/scene';

const corps = html.slice(html.indexOf('<header'), html.indexOf('<script'));

let sons: string[] = [];
let demonter = () => {};
vi.mock('../src/sons', () => ({
  basculerSon: () => true,
  preparerSon: () => {},
  sonActif: () => true,
  sonAube: () => sons.push('aube'),
  sonDistribution: () => {},
  sonEtoile: () => sons.push('étoile'),
  sonJuste: () => sons.push('juste'),
  sonErreur: () => sons.push('erreur'),
  sonPose: (qui: string) => sons.push(`pose ${qui}`),
  sonReussite: () => sons.push('réussite'),
}));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
  sons = [];
  localStorage.clear();
  document.body.innerHTML = corps;
  document.documentElement.className = '';
});
afterEach(() => {
  demonter();
  vi.useRealTimers();
});

function hasard(graine: number) {
  let x = graine;
  return () => (x = (x * 16807) % 2147483647) / 2147483647;
}

/** Scène factice : elle note tout ce que la scène 3D reçoit. */
function sceneTemoin(recu: string[]): SceneDeJeu {
  const noter = (nom: string) => (...a: unknown[]) => { recu.push(`${nom} ${JSON.stringify(a)}`); };
  return {
    plan: noter('plan'), synchroniser: noter('vue'), posee: noter('posée'), fautive: noter('faute'),
    juste: noter('juste'), etoile: noter('étoile'), humeur: noter('humeur'), detruire: () => {},
  };
}

/** Tout ce que le joueur peut percevoir avant 5 s d'attente : page, sons et ordres donnés à la scène. */
async function observer(delai: number): Promise<string[]> {
  document.body.innerHTML = corps;
  sons = [];
  demonter();
  const recu: string[] = [];
  demonter = monter({ robot: () => delai, hasard: hasard(3), horloge: () => performance.now(), scene: sceneTemoin(recu) });
  document.getElementById('commencer')!.click();
  const releve: string[] = [];
  for (let t = 0; t < 6000; t += 100) {
    await vi.advanceTimersByTimeAsync(100);
    releve.push(`${document.body.innerHTML}|${sons.join()}|${recu.join()}`);
  }
  return releve;
}

it("n'affiche et ne joue rien qui dépende du délai choisi par le robot", async () => {
  // Le robot posera après 6 s ou 36 s (délais du modèle × 0,4), en plus de la distribution : rien ne doit les distinguer avant.
  const court = await observer(15);
  const long = await observer(90);
  expect(court.length).toBe(60);
  expect(court).toEqual(long);
  // Le contrôle voit bien une différence quand la carte tombe vraiment.
  expect(await observer(4)).not.toEqual(long);
});

it('joue une manche au clavier et annonce le résultat', async () => {
  const [vous, robot] = distribuer(1, hasard(3));
  demonter = monter({ robot: () => 1000, hasard: hasard(3), horloge: () => performance.now() });
  document.getElementById('commencer')!.click();
  await vi.advanceTimersByTimeAsync(2500);
  document.body.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
  await vi.advanceTimersByTimeAsync(6000);
  expect(document.getElementById('suivante')).not.toBeNull();
  expect(sons).toEqual(vous[0] < robot[0] ? ['pose vous', 'pose robot', 'réussite'] : ['pose vous', 'erreur', 'réussite']);
});

it("s'arrête quand la dernière vie est perdue, puis permet de rejouer", async () => {
  // Le robot joue aussitôt : il se trompe dès que vous tenez une carte plus petite.
  demonter = monter({ robot: () => 0.01, hasard: hasard(5), horloge: () => performance.now() });
  document.getElementById('commencer')!.click();
  for (let i = 0; i < 400 && !document.getElementById('rejouer'); i++) {
    await vi.advanceTimersByTimeAsync(250);
    document.getElementById('suivante')?.click();
  }
  expect(document.body.dataset.ecran).toBe('fin');
  expect(document.getElementById('etat')!.textContent).toMatch(/(Vies|Lives)\s?: 0/);
  document.getElementById('rejouer')!.click();
  expect(document.body.dataset.ecran).toBe('jeu');
  expect(document.getElementById('etat')!.textContent).toMatch(/(Vies|Lives)\s?: 3/);
});

it('met la partie en pause quand l’onglet est masqué', async () => {
  demonter = monter({ robot: () => 12, hasard: hasard(3), horloge: () => performance.now() });
  document.getElementById('commencer')!.click();
  await vi.advanceTimersByTimeAsync(2000);
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  document.dispatchEvent(new Event('visibilitychange'));
  await vi.advanceTimersByTimeAsync(60000);
  expect(sons).toEqual([]);
  expect(document.getElementById('reprendre')).not.toBeNull();
  vi.restoreAllMocks();
  document.getElementById('reprendre')!.click();
  await vi.advanceTimersByTimeAsync(6000);
  expect(sons[0]).toBe('pose robot');
});

it('garde le rythme du joueur entre deux visites, et sait l’oublier', async () => {
  localStorage.setItem('the-mind-rythme', JSON.stringify({ delais: 60, ecarts: 30, n: 6 }));
  demonter = monter({ robot: () => 1000, hasard: hasard(3), horloge: () => performance.now() });
  expect(document.getElementById('souvenir')!.hidden).toBe(false);
  expect(document.getElementById('souvenir')!.textContent).toMatch(/[78][.,]\d/);
  document.getElementById('oublier')!.click();
  expect(document.getElementById('souvenir')!.hidden).toBe(true);
  expect(JSON.parse(localStorage.getItem('the-mind-rythme')!)).toMatchObject({ n: 0 });
});

it('ignore un souvenir abîmé', () => {
  for (const abime of ['pas du JSON', '{"delais":"x"}', 'null', '{"delais":5,"ecarts":0,"n":3}']) {
    localStorage.setItem('the-mind-rythme', abime);
    demonter();
    document.body.innerHTML = corps;
    demonter = monter({ horloge: () => performance.now() });
    expect(document.getElementById('souvenir')!.hidden).toBe(true);
  }
});

it('joue la nuit noire avec deux vies et sans étoile, et garde son record à part', async () => {
  demonter = monter({ robot: () => 1000, hasard: hasard(3), horloge: () => performance.now() });
  document.getElementById('noire')!.click();
  await vi.advanceTimersByTimeAsync(2000);
  expect(document.getElementById('etat')!.textContent).toMatch(/(Vies|Lives)\s?: 2/);
  expect(document.getElementById('etoile')!.hidden).toBe(true);
  document.getElementById('poser')!.click();
  await vi.advanceTimersByTimeAsync(6000);
  expect(localStorage.getItem('the-mind-record-noire')).toBe('1');
  expect(localStorage.getItem('the-mind-record')).toBeNull();
});
