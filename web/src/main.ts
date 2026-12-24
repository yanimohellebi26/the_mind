import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import './style.css';
import { monter } from './jeu';
import type { SceneDeJeu } from './scene/scene';

/** La scène est chargée à part ; sans WebGL, la partie se joue avec les boutons et les textes. */
async function chargerScene(): Promise<SceneDeJeu | null> {
  try {
    const [{ creerScene }] = await Promise.all([import('./scene/scene'), document.fonts.load('700 100px "Barlow Condensed"', '0123456789')]);
    const dire = (nom: string) => () => document.dispatchEvent(new Event(nom));
    return creerScene(document.getElementById('scene')!, { surCarte: dire('table:carte'), surEtoile: dire('table:etoile'), bordTexte: () => document.getElementById('colonne')!.getBoundingClientRect().right });
  } catch {
    document.body.classList.add('sans-scene');
    return null;
  }
}

// En développement seulement : ?vitesse=6 accélère l'horloge pour relire toute une partie.
const vitesse = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('vitesse') ?? 1) : 1;
monter({ scene: await chargerScene(), horloge: () => performance.now() * vitesse });
document.body.classList.add('pret');
