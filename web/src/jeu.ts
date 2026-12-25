// Interface : relie le moteur, la scène 3D, les sons et les textes.
import { dessinerFeuille, dessinerNuit } from './feuille';
import { ecrire, lire } from './memoire';
import { attentePourDix, heures, Partie, rythmeMoyen, type Etoile, type Faute, type Pose } from './partie';
import { MAX_MANCHES, NUITS, type Hasard, type Nuit } from './regles';
import { retenir, type Observations, type Robot } from './robot';
import type { SceneDeJeu } from './scene/scene';
import { basculerSon, preparerSon, sonActif, sonAube, sonDistribution, sonErreur, sonEtoile, sonJuste, sonPose, sonReussite } from './sons';
import { textes, type Langue } from './textes';

const DUREE_DISTRIBUTION = 1500;
const DUREE_ARRET = 2800;
/** Une faute s'explique en deux phrases : on laisse le temps de les lire. */
const DUREE_FAUTE = 3600;
/** Écart entre deux cartes quand une main se vide d'un coup, en secondes. */
const CASCADE = 0.22;

/** Rythme gardé d'une visite à l'autre. Une valeur abîmée ne compte pas. */
function lireRythme(): Observations {
  try {
    const { delais, ecarts, n } = JSON.parse(lire('rythme') ?? '{}') as Observations;
    return retenir({ delais: Number(delais), ecarts: Number(ecarts), n: Number(n) });
  } catch {
    return retenir({ delais: 0, ecarts: 0, n: 0 });
  }
}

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
  let observations = lireRythme();
  let nuit: Nuit = 'claire';
  /** Attente du robot pour dix points au début de la partie : le compteur de la leçon va à ce rythme. */
  let dixAuDepart = attentePourDix(observations);
  let libres = 0;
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

  function dire(f: () => string, annonce = false): void {
    message = f;
    el('message').classList.toggle('annonce', annonce);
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
    el('etoile-texte').innerHTML = t().etoile(v.etoiles);
    el('bouton-pause').hidden = v.phase !== 'manche' || v.enPause;
    el('etat').textContent = t().etat(v.niveau, v.cartesRobot, v.vies);
    const flammes = Math.max(v.vies, NUITS[v.nuit].vies);
    el('vies').innerHTML = Array.from({ length: flammes }, (_, i) => `<svg viewBox="0 0 16 22" class="${i < v.vies ? '' : 'eteinte'}"><path d="M8 1c4 5 6 8 6 12a6 6 0 0 1-12 0c0-4 2-7 6-12z"/></svg>`).join('');
    scene?.synchroniser(v);
  }

  function traduire(): void {
    document.documentElement.lang = langue;
    document.title = t().titre;
    document.querySelector('meta[name=description]')?.setAttribute('content', t().description);
    el('accroche').textContent = t().accroche;
    el('commencer').textContent = t().commencer;
    el('noire').textContent = t().noire;
    el('noire-texte').textContent = t().noireTexte;
    el('oublier').textContent = t().oublier;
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
    const records = (['claire', 'noire'] as const).filter((x) => record(x).manches > 0);
    el('record').hidden = records.length === 0;
    el('record').textContent = records.map((x) => t().record(x, record(x).manches, record(x).fautes)).join(' ');
    el('souvenir').hidden = observations.n === 0;
    el('souvenir-texte').textContent = observations.n ? t().souvenir(attentePourDix(observations)) : '';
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

  function nouvellePartie(choix: Nuit = nuit): void {
    nuit = choix;
    observations = retenir(observations);
    dixAuDepart = attentePourDix(observations);
    preparerSon();
    fermerPanneau();
    for (const id of minuteries) clearTimeout(id);
    minuteries.clear();
    partie = new Partie({ nuit, horloge, hasard: o.hasard, robot: o.robot, observations, surPose, surFaute, surEtoile });
    ecran('jeu');
    mancheSuivante();
  }

  function mancheSuivante(): void {
    if (!partie) return;
    fermerPanneau();
    partie.distribuer();
    const { manche, main } = partie.vue();
    dire(manche === 1 ? () => t().lecon(main[0]) : manche === 2 ? () => t().lecon2 : manche === 3 && nuit === 'claire' ? () => t().leconEtoile : () => '');
    sonDistribution(manche);
    rafraichir();
    apres(DUREE_DISTRIBUTION, () => {
      partie?.lancer();
      if (document.hidden) pause();
      rafraichir();
    });
  }

  function surPose(p: Pose): void {
    // Une main vide laisse tomber le reste de l'autre : les cartes partent l'une après l'autre.
    libres = p.libre ? libres + 1 : 0;
    const retard = libres * CASCADE;
    scene?.posee(p.qui, p.carte, retard);
    sonPose(p.qui, p.carte, retard);
    if (!p.juste) {
      dire(() => '');
      return;
    }
    scene?.juste();
    sonJuste(retard);
    dire(() => t().juste(p.carte));
  }

  function surFaute(f: Faute): void {
    scene?.fautive(f, f.pose.qui === 'vous' ? 'robot' : 'vous');
    sonErreur();
    dire(() => t().faute(f), true);
    apres(DUREE_FAUTE, reprendreApresArret);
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
    if (document.hidden) pause();
    apresCoup();
  }

  /** Après chaque carte : fin de manche, fin de partie ou suite. */
  function apresCoup(): void {
    if (!partie) return;
    rafraichir();
    const v = partie.vue();
    const cascade = libres * CASCADE * 1000;
    if (v.phase === 'entre') {
      const p = partie;
      noterRecord(v.manche);
      // Après deux cartes à un point près, le robot souffle d'abord.
      apres(p.historique.at(-1)?.juste ? 1300 : 0, () => scene?.humeur('content'));
      sonReussite();
      const heure = heures(p.historique, p.fautes, v.manche)[v.manche - 1];
      apres(1300 + cascade, () => ouvrirPanneau('entre', () => `<h2>${t().reussie(v.manche)}</h2><p>${[t().bilanManche(heure.fautes, heure.justes), t().gain(v.gain)].filter(Boolean).join(' ')}</p>
        <button type="button" class="principal" id="suivante">${t().suivante(v.manche + 1)}</button>`, { suivante: mancheSuivante }));
    } else if (v.phase === 'gagnee') {
      noterRecord(MAX_MANCHES, partie.fautes.length);
      sonAube();
      ecran('fin');
      scene?.humeur('content');
      apres(2600 + cascade, fin);
    } else if (v.phase === 'perdue') {
      noterRecord(partie.reussies);
      ecran('fin');
      scene?.humeur('desole');
      apres(1100, fin);
    }
  }

  const cle = (nom: string, x: Nuit) => (x === 'noire' ? `${nom}-noire` : nom);

  function record(x: Nuit): { manches: number; fautes: number | null } {
    const fautes = lire(cle('fautes', x));
    return { manches: Number(lire(cle('record', x)) ?? 0), fautes: fautes === null ? null : Number(fautes) };
  }

  /** Une nuit entière se compare ensuite au nombre de fautes. */
  function noterRecord(n: number, fautes: number | null = null): void {
    ecrire('rythme', JSON.stringify(retenir(observations)));
    const avant = record(nuit);
    if (n > avant.manches) ecrire(cle('record', nuit), String(n));
    if (fautes !== null && fautes < (avant.fautes ?? Infinity)) ecrire(cle('fautes', nuit), String(fautes));
  }

  function oublier(): void {
    observations = retenir({ delais: 0, ecarts: 0, n: 0 });
    ecrire('rythme', JSON.stringify(observations));
    traduire();
    el('commencer').focus({ preventScroll: true });
  }

  function fin(): void {
    const p = partie;
    if (!p) return;
    const v = p.vue();
    const gagnee = v.phase === 'gagnee';
    // Le robot n'apprend rien d'une carte posée trop tôt : la phrase de fin non plus.
    const vous = rythmeMoyen(p.historique.filter((x) => !p.fautes.some((f) => f.pose === x)), 'vous');
    const dix = attentePourDix(p.observations);
    const heuresJouees = heures(p.historique, p.fautes, v.manche);
    const justes = heuresJouees.reduce((s, h) => s + h.justes, 0);
    const autre: Nuit = nuit === 'claire' ? 'noire' : 'claire';
    ouvrirPanneau(`fin ${gagnee ? 'gagnee' : 'perdue'}`, () => `<h2>${gagnee ? t().gagnee : t().perdue(v.manche)}</h2>
      ${gagnee ? `<p>${t().gagneeTexte(p.fautes.length)}</p>` : ''}
      ${dessinerNuit(heuresJouees, !gagnee, t())}
      ${justes ? `<p>${t().justes(justes)}</p>` : ''}
      ${vous !== null ? `<p>${t().appris(vous * 10, dixAuDepart, dix)}</p>` : ''}
      <div class="rangee"><button type="button" class="principal" id="rejouer">${t().rejouer}</button><button type="button" class="secondaire" id="autre">${t().nuit[autre]}</button><button type="button" class="lien" id="quitter">${t().accueil}</button></div>
      <details id="rythmes"><summary>${t().feuille}</summary><figure id="feuille"></figure></details>`, { rejouer: () => nouvellePartie(), autre: () => nouvellePartie(autre), quitter });
    const details = el<HTMLDetailsElement>('rythmes');
    details.addEventListener('toggle', () => {
      if (!details.open) return;
      dessinerFeuille(el('feuille'), p.historique, p.fautes, t());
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
    const compte = visible ? Math.min(50, v.niveau + Math.floor((v.ecoule / dixAuDepart) * 10)) : -1;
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

  el('commencer').onclick = () => nouvellePartie('claire');
  el('noire').onclick = () => nouvellePartie('noire');
  el('oublier').onclick = oublier;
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
