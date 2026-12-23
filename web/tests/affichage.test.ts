// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import html from '../index.html?raw';
import { monter } from '../src/jeu';
import { distribuer } from '../src/regles';

const corps = html.slice(html.indexOf('<header'), html.indexOf('<script'));

let sons: string[] = [];
let demonter = () => {};
vi.mock('../src/sons', () => ({
  basculerSon: () => true,
  preparerSon: () => {},
  sonActif: () => true,
  sonErreur: () => sons.push('erreur'),
  sonPose: (qui: string) => sons.push(`pose ${qui}`),
  sonReussite: () => sons.push('réussite'),
}));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'performance'] });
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

/** Tout ce que le joueur peut percevoir pendant 6 s d'attente, relevé tous les 100 ms. */
async function observer(delai: number): Promise<string[]> {
  document.body.innerHTML = corps;
  sons = [];
  demonter();
  demonter = monter({ robot: () => delai, hasard: hasard(3), horloge: () => performance.now() });
  document.getElementById('commencer')!.click();
  const releve: string[] = [];
  for (let t = 0; t < 6000; t += 100) {
    await vi.advanceTimersByTimeAsync(100);
    releve.push(`${document.body.innerHTML}|${sons.join()}`);
  }
  return releve;
}

it("n'affiche et ne joue rien qui dépende du délai choisi par le robot", async () => {
  // Le robot posera après 7,5 s ou 45 s (délais du modèle × 0,5) : rien ne doit les distinguer avant.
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
  await vi.advanceTimersByTimeAsync(1500);
  document.body.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
  await vi.advanceTimersByTimeAsync(4000);
  if (vous[0] < robot[0]) {
    expect(document.getElementById('suivante')).not.toBeNull();
    expect(sons).toEqual(['pose vous', 'pose robot', 'réussite']);
  } else {
    expect(document.body.dataset.ecran).toBe('fin');
    expect(document.getElementById('feuille')!.textContent).toContain(String(robot[0]));
    expect(sons).toEqual(['pose vous', 'erreur']);
  }
});

it('met la partie en pause quand l’onglet est masqué', async () => {
  demonter = monter({ robot: () => 10, hasard: hasard(3), horloge: () => performance.now() });
  document.getElementById('commencer')!.click();
  await vi.advanceTimersByTimeAsync(1500);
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
