// Interface : relie le moteur, la scène 3D, les sons et les textes.
import { dessinerFeuille } from './feuille';
import { ecrire, lire } from './memoire';
import { ECHELLE, Partie, rythmeMoyen, type Etoile, type Faute, type Pose } from './partie';
import { MAX_MANCHES, VIES_DEPART, type Hasard } from './regles';
import type { Observations, Robot } from './robot';
import type { SceneDeJeu } from './scene/scene';
import { basculerSon, preparerSon, sonActif, sonAube, sonDistribution, sonErreur, sonEtoile, sonPose, sonReussite } from './sons';
import { textes, type Langue } from './textes';

/** Secondes réelles par point du compteur de la première manche : le rythme de départ du robot. */
const RYTHME_LECON = 1.1 * ECHELLE;
const DUREE_DISTRIBUTION = 1500;
const DUREE_ARRET = 2800;

interface Options {
  horloge?: () => number;
  hasard?: Hasard;
  robot?: Robot;
  scene?: SceneDeJeu | null;
}

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export function monter(o: Options = {}): () => void {
  const horloge = o.horloge ?? (() => performance.now());
  const scene = o.scene ?? null;
  const observations: Observations = { delais: 0, ecarts: 0, n: 0 };
  let langue: Langue = (lire('langue') as Langue | null) ?? (navigator.language?.startsWith('en') ? 'en' : 'fr');
  let partie: Partie | null = null;
  let message: () => string = () => '';
  let panneau: (() => void) | null = null;
  let compteVu = -1;
  let trame = 0;
  const minuteries = new Set<ReturnType<typeof setTimeout>>();
  const t = () => textes[langue];

  function apres(ms: number, f: () => void): void {
    const id = setTimeout(() => { minuteries.delete(id); f(); }, ms);
    minuteries.add(id);
  }

  function dire(f: () => string): void {
    message = f;
    el('message').textContent = f();
  }

  function rafraichir(): void {
    if (!partie) return;
    const v = partie.vue();
    const active = v.phase === 'manche' && !v.enPause;
    el('manche').textContent = v.manche ? t().manche(v.manche) : '';
    const poser = el<HTMLButtonElement>('poser');
    poser.disabled = !active || !v.main.length;
    poser.textContent = v.main.length ? t().poserCarte(v.main[0]) : '';
    poser.hidden = !v.main.length;
    const etoile = el<HTMLButtonElement>('etoile');
    etoile.disabled = !active || v.etoiles === 0;
    etoile.hidden = v.etoiles === 0;
    el('etoile-texte').textContent = t().etoile(v.etoiles);
    el('bouton-pause').hidden = v.phase !== 'manche' || v.enPause;
    el('etat').textContent = t().etat(v.niveau, v.cartesRobot, v.vies);
    const flammes = Math.max(v.vies, VIES_DEPART);
    el('vies').innerHTML = Array.from({ length: flammes }, (_, i) => `<svg viewBox="0 0 16 22" class="${i < v.vies ? '' : 'eteinte'}"><path d="M8 1c4 5 6 8 6 12a6 6 0 0 1-12 0c0-4 2-7 6-12z"/></svg>`).join('');
    scene?.synchroniser(v);
  }

  function traduire(): void {
    document.documentElement.lang = langue;
    document.title = t().titre;
    document.querySelector('meta[name=description]')?.setAttribute('content', t().description);
    el('accroche').textContent = t().accroche;
    el('commencer').textContent = t().commencer;
    el('source').textContent = t().source;
    el('mention').textContent = t().mention;
    el('compte-texte').textContent = t().compte;
    const son = el('bouton-son');
    son.setAttribute('aria-label', t().son(sonActif()));
    son.classList.toggle('muet', !sonActif());
    el('bouton-pause').setAttribute('aria-label', t().pause);
    const l = el('bouton-langue');
    l.textContent = langue === 'fr' ? 'EN' : 'FR';
    l.setAttribute('aria-label', t().langue);
    const record = Number(lire('record') ?? 0);
    el('record').hidden = record === 0;
    el('record').textContent = record ? t().record(record) : '';
    el('message').textContent = message();
    panneau?.();
    rafraichir();
  }

  function ecran(nom: 'accueil' | 'jeu' | 'fin'): void {
    document.body.dataset.ecran = nom;
    el('accueil').hidden = nom !== 'accueil';
    el('jeu').hidden = nom !== 'jeu';
    el('manche').hidden = el('vies').hidden = nom !== 'jeu';
    if (nom !== 'jeu') el('bouton-pause').hidden = true;
    scene?.plan(nom === 'jeu' ? 'table' : nom);
  }

  function fermerPanneau(): void {
    panneau = null;
    el('panneau').hidden = true;
    el('panneau').replaceChildren();
  }

  function ouvrirPanneau(genre: string, contenu: () => string, actions: Record<string, () => void>): void {
    const cadre = el('panneau');
    panneau = () => {
      cadre.className = `panneau ${genre}`;
      cadre.innerHTML = contenu();
      for (const [id, f] of Object.entries(actions)) el(id).addEventListener('click', f);
    };
    panneau();
    cadre.hidden = false;
    el(Object.keys(actions)[0]).focus({ preventScroll: true });
  }

  function nouvellePartie(): void {
    preparerSon();
    fermerPanneau();
    for (const id of minuteries) clearTimeout(id);
    minuteries.clear();
    partie = new Partie({ horloge, hasard: o.hasard, robot: o.robot, observations, surPose, surFaute, surEtoile });
    ecran('jeu');
    mancheSuivante();
  }

  function mancheSuivante(): void {
    if (!partie) return;
    fermerPanneau();
    partie.distribuer();
    const { manche, main } = partie.vue();
    dire(manche === 1 ? () => t().lecon(main[0]) : manche === 2 ? () => t().lecon2 : manche === 3 ? () => t().leconEtoile : () => '');
    sonDistribution(manche);
    rafraichir();
    apres(DUREE_DISTRIBUTION, () => {
      partie?.lancer();
      if (document.hidden) pause();
      rafraichir();
    });
  }

  function surPose(p: Pose): void {
    scene?.posee(p.qui, p.carte);
    sonPose(p.qui, p.carte);
    if (p.manche > 1) dire(() => '');
  }

  function surFaute(f: Faute): void {
    scene?.fautive(f, f.pose.qui === 'vous' ? 'robot' : 'vous');
    sonErreur();
    dire(() => t().faute(f));
    apres(DUREE_ARRET, reprendreApresArret);
  }

  function surEtoile(e: Etoile): void {
    scene?.etoile(e);
    sonEtoile();
    dire(() => t().etoileLancee(e));
    apres(DUREE_ARRET, reprendreApresArret);
  }

  function reprendreApresArret(): void {
    if (!partie) return;
    dire(() => '');
    partie.continuer();
    apresCoup();
  }

  /** Après chaque carte : fin de manche, fin de partie ou suite. */
  function apresCoup(): void {
    if (!partie) return;
    rafraichir();
    const v = partie.vue();
    if (v.phase === 'entre') {
      noterRecord(v.manche);
      scene?.humeur('content');
      sonReussite();
      apres(1300, () => ouvrirPanneau('entre', () => `<h2>${t().reussie(v.manche)}</h2><p>${t().gain(v.gain)}</p>
        <button type="button" class="principal" id="suivante">${t().suivante(v.manche + 1)}</button>`, { suivante: mancheSuivante }));
    } else if (v.phase === 'gagnee') {
      noterRecord(MAX_MANCHES);
      sonAube();
      ecran('fin');
      scene?.humeur('content');
      apres(2600, fin);
    } else if (v.phase === 'perdue') {
      noterRecord(partie.reussies);
      ecran('fin');
      scene?.humeur('desole');
      apres(1100, fin);
    }
  }

  function noterRecord(n: number): void {
    if (n > Number(lire('record') ?? 0)) ecrire('record', String(n));
  }

  function fin(): void {
    const p = partie;
    if (!p) return;
    const v = p.vue();
    const gagnee = v.phase === 'gagnee';
    const vous = rythmeMoyen(p.historique, 'vous');
    const robot = rythmeMoyen(p.historique, 'robot');
    ouvrirPanneau(`fin ${gagnee ? 'gagnee' : 'perdue'}`, () => `<h2>${gagnee ? t().gagnee : t().perdue(v.manche)}</h2>
      ${gagnee ? `<p>${t().gagneeTexte(p.fautes.length)}</p>` : ''}
      ${vous !== null && robot !== null ? `<p>${t().proche(vous, robot)}</p>` : ''}
      <div class="rangee"><button type="button" class="principal" id="rejouer">${t().rejouer}</button><button type="button" class="lien" id="quitter">${t().accueil}</button></div>
      <details id="rythmes"><summary>${t().feuille}</summary><figure id="feuille"></figure></details>`, { rejouer: nouvellePartie, quitter: quitter });
    const details = el<HTMLDetailsElement>('rythmes');
    details.addEventListener('toggle', () => {
      if (!details.open) return;
      dessinerFeuille(el('feuille'), p.historique, p.fautes.at(-1) ?? null, t());
      details.scrollIntoView({ block: 'nearest' });
    });
  }

  function quitter(): void {
    partie = null;
    fermerPanneau();
    ecran('accueil');
    traduire();
  }

  function pause(): void {
    if (partie?.vue().phase !== 'manche' || partie.vue().enPause) return;
    partie.mettreEnPause();
    rafraichir();
    ouvrirPanneau('pause', () => `<h2>${t().enPause}</h2><p>${t().enPauseTexte}</p>
      <div class="rangee"><button type="button" class="principal" id="reprendre">${t().reprendre}</button><button type="button" class="lien" id="quitter">${t().accueil}</button></div>`,
    { reprendre: () => { fermerPanneau(); partie?.reprendre(); rafraichir(); }, quitter });
  }

  function poser(): void {
    if (!partie || partie.vue().phase !== 'manche' || partie.vue().enPause) return;
    partie.poser();
    if (partie.vue().phase === 'arret') rafraichir();
    else apresCoup();
  }

  function etoile(): void {
    partie?.lancerEtoile();
    rafraichir();
  }

  function boucle(): void {
    trame = requestAnimationFrame(boucle);
    if (!partie) return;
    const avant = partie.historique.length;
    partie.avancer();
    if (partie.historique.length !== avant) {
      if (partie.vue().phase === 'arret') rafraichir();
      else apresCoup();
    }
    const v = partie.vue();
    const visible = v.manche === 1 && v.phase === 'manche';
    const compte = visible ? Math.min(50, v.niveau + Math.floor(v.ecoule / RYTHME_LECON)) : -1;
    if (compte !== compteVu) {
      compteVu = compte;
      el('compte').hidden = !visible;
      el('compte-nombre').textContent = visible ? String(compte) : '';
    }
  }

  function touche(e: KeyboardEvent): void {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === ' ' && document.body.dataset.ecran === 'jeu' && el('panneau').hidden) {
      e.preventDefault();
      poser();
    } else if (e.key.toLowerCase() === 'e' && document.body.dataset.ecran === 'jeu') etoile();
    else if (e.key === 'Escape' || e.key.toLowerCase() === 'p') pause();
  }
  const cachee = () => { if (document.hidden) pause(); };

  el('commencer').onclick = nouvellePartie;
  el('poser').onclick = poser;
  el('etoile').onclick = etoile;
  el('bouton-pause').onclick = pause;
  el('bouton-son').onclick = () => { preparerSon(); basculerSon(); traduire(); };
  el('bouton-langue').onclick = () => { langue = langue === 'fr' ? 'en' : 'fr'; ecrire('langue', langue); traduire(); };
  document.addEventListener('keydown', touche);
  document.addEventListener('visibilitychange', cachee);
  document.addEventListener('table:carte', poser);
  document.addEventListener('table:etoile', etoile);
  ecran('accueil');
  traduire();
  trame = requestAnimationFrame(boucle);

  return () => {
    cancelAnimationFrame(trame);
    for (const id of minuteries) clearTimeout(id);
    document.removeEventListener('keydown', touche);
    document.removeEventListener('visibilitychange', cachee);
    document.removeEventListener('table:carte', poser);
    document.removeEventListener('table:etoile', etoile);
    scene?.detruire();
  };
}
