// Affichage : lit la vue du moteur, dessine la marée et transmet les gestes du joueur.
import { ECHELLE, Partie, rythmeMoyen, type Joueur, type Pose } from './partie';
import { MAX_CARTES, MAX_MANCHES, type Hasard } from './regles';
import type { Observations, Robot } from './robot';
import { ecrire, lire } from './memoire';
import { dessinerFeuille } from './feuille';
import { basculerSon, preparerSon, sonActif, sonErreur, sonPose, sonReussite } from './sons';
import { textes, type Langue } from './textes';

// Durées fixes : aucune ne dépend du délai choisi par le robot.
const VOL = 320;
const DISTRIBUTION = 900;
const ENTRE_CARTES_LIBRES = 420;
const LAME = 1500;
const CALME = 900;
const ECART_FANIONS = 27;
const EXEMPLE: Pose[] = ([[7, 'vous'], [12, 'robot'], [23, 'vous']] as const).map(([carte, qui]) => (
  { carte, qui, manche: 0, ecart: 0, attente: 0, libre: false }));

export interface OptionsJeu {
  robot?: Robot;
  horloge?: () => number;
  hasard?: Hasard;
}

const id = <T extends Element = HTMLElement>(nom: string) => document.getElementById(nom) as unknown as T;
const pause = (ms: number) => new Promise<void>((fin) => setTimeout(fin, ms));
const calme = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Branche le jeu sur la page ; la fonction renvoyée le débranche. */
export function monter(options: OptionsJeu = {}): () => void {
  const fin = new AbortController();
  const { signal } = fin;
  let langue: Langue = (lire('langue') as Langue | null) ?? (navigator.language.startsWith('fr') ? 'fr' : 'en');
  let t = textes[langue];
  let partie = new Partie(options);
  // Le rythme observé est gardé d'une partie à l'autre, comme dans la version C.
  const observations: Observations = partie.observations;

  // Ce qui est montré : en retard sur le moteur quand les dernières cartes défilent.
  let main: number[] = [];
  let cartesRobot = 0;
  let poses: Pose[] = EXEMPLE;
  let file: Pose[] = [];
  let videEnCours = false;
  let ecran: 'accueil' | 'jeu' | 'fin' = 'accueil';
  let pret = false;
  let dernierePose = 0;

  const mer = id('mer');
  const quai = id('quai');
  const feuille = id('feuille');
  const repere = id('repere');

  // --- Géométrie de l'échelle ---------------------------------------------

  const mesures = () => {
    const hauteur = mer.clientHeight || 600;
    const etroit = (mer.clientWidth || 1200) < 600;
    const haut = etroit ? 108 : 132;
    const bas = 70;
    return { hauteur, haut, bas, etroit, pas: (hauteur - haut - bas) / MAX_CARTES };
  };
  const y = (n: number) => {
    const m = mesures();
    return m.hauteur - m.bas - n * m.pas;
  };

  function placerFanions(liste: Pose[]): Map<number, number> {
    const places = new Map<number, number>();
    const fond = mesures().hauteur - ECART_FANIONS / 2;
    for (const qui of ['vous', 'robot'] as Joueur[]) {
      const cartes = liste.filter((p) => p.qui === qui).map((p) => p.carte).sort((a, b) => b - a);
      const ys = cartes.map(y);
      for (let i = 1; i < ys.length; i++) ys[i] = Math.max(ys[i], ys[i - 1] + ECART_FANIONS);
      for (let i = ys.length - 1; i >= 0; i--) ys[i] = Math.min(ys[i], i === ys.length - 1 ? fond : ys[i + 1] - ECART_FANIONS);
      cartes.forEach((c, i) => places.set(c, ys[i]));
    }
    return places;
  }

  function dessinerMer(): void {
    const m = mesures();
    const niveau = poses.at(-1)?.carte ?? 0;
    const large = m.etroit ? 64 : 92;
    const patte = m.etroit ? 14 : 26;
    const total = large + 2 * patte;
    const places = placerFanions(poses);
    mer.style.setProperty('--surface', `${y(niveau)}px`);
    mer.style.setProperty('--demi', `${total / 2}px`);

    const damier: string[] = [];
    const chiffres: string[] = [];
    for (let n = 1; n <= MAX_CARTES; n++) {
      const cote = n % 2 ? patte : patte + large - 12;
      damier.push(`<rect x="${cote}" y="${y(n).toFixed(1)}" width="12" height="${m.pas.toFixed(1)}"/>`);
      if (n % 5 === 0) {
        const grand = n % 10 === 0;
        chiffres.push(`<path d="M${patte} ${y(n).toFixed(1)}h${grand ? large : 18}"/>`
          + `<text x="${total / 2}" y="${(y(n) + (grand ? 20 : 13)).toFixed(1)}" class="${grand ? 'dizaine' : 'cinq'}">${n}</text>`);
      }
    }
    const pattes = poses.map((p) => {
      const dx = p.qui === 'vous' ? [patte, 0] : [patte + large, total];
      return `<path class="patte" d="M${dx[0]} ${y(p.carte).toFixed(1)}L${dx[1]} ${places.get(p.carte)!.toFixed(1)}"/>`;
    });
    const echelle = id<SVGSVGElement>('echelle');
    echelle.setAttribute('viewBox', `0 0 ${total} ${m.hauteur}`);
    echelle.setAttribute('width', String(total));
    echelle.setAttribute('height', String(m.hauteur));
    echelle.setAttribute('aria-label', t.echelle(ecran === 'jeu' ? niveau : 0));
    echelle.innerHTML = `<rect class="planche" x="${patte}" y="${y(MAX_CARTES) - 14}" width="${large}" height="${m.hauteur}"/>`
      + `<g class="damier">${damier.join('')}</g><g class="graduations">${chiffres.join('')}</g>`
      + `<rect class="noye" x="${patte}" y="0" width="${large}" height="${m.hauteur}"/>${pattes.join('')}`;

    id('fanions').innerHTML = poses.map((p, i) => (
      `<span class="fanion ${p.qui}${i === poses.length - 1 ? ' dernier' : ''}" data-carte="${p.carte}" style="top:${places.get(p.carte)!.toFixed(1)}px">${p.carte}</span>`)).join('');
    const chiffre = id('niveau');
    chiffre.textContent = niveau ? String(niveau) : '';
    // Eau trop haute pour écrire au-dessus : le chiffre passe sous la surface.
    chiffre.classList.toggle('dessous', y(niveau) < chiffre.offsetHeight + 62);
    id('robot-nom').textContent = t.robot;
    id('robot-cartes').textContent = ecran === 'jeu' ? t.cartesRobot(cartesRobot) : '';
  }

  // --- Quai : textes, main et boutons ---------------------------------------

  function carteHtml(c: number, jouable: boolean): string {
    const eau = `<span class="ligne-eau" style="height:${2 * c}%"></span>`;
    return jouable
      ? `<button type="button" class="carte jouable" id="jouer" aria-label="${t.poserCarte(c)}" ${pret ? '' : 'aria-disabled="true"'}>${eau}<b>${c}</b><span class="verbe">${t.poser}</span></button>`
      : `<span class="carte">${eau}<b>${c}</b></span>`;
  }

  function consigne(): string {
    const { manche, faute } = partie.vue();
    if (faute) return t.faute(faute);
    if (!main.length) return t.plusRien;
    if (manche === 1) return t.lecon(main[0]);
    if (manche === 2 && !poses.length) return t.sansRepere;
    return t.consigne(main[0], poses.at(-1)?.carte ?? 0);
  }

  function dessinerQuai(): void {
    const avaitFocus = quai.contains(document.activeElement);
    const vue = partie.vue();
    const record = Number(lire('record') ?? 0);
    if (ecran === 'accueil') {
      quai.innerHTML = `<div class="accueil"><h1>The Mind</h1><div class="accroche"><p>${t.accroche}</p>`
        + `<button type="button" class="action" id="commencer">${t.commencer}</button>${record ? `<p class="record">${t.record(record)}</p>` : ''}</div>`
        + `<p class="mention">${t.mention} <a href="https://github.com/yanimohellebi26/the_mind">${t.source}</a></p></div>`;
      id('commencer').onclick = commencer;
    } else if (vue.enPause) {
      quai.innerHTML = `<div class="message"><h2>${t.enPause}</h2><p>${t.enPauseTexte}</p></div>`
        + `<button type="button" class="action" id="reprendre">${t.reprendre}</button>`;
      id('reprendre').onclick = reprendre;
    } else if (vue.phase === 'entre' && !file.length && !videEnCours) {
      const vous = rythmeMoyen(partie.historique, 'vous');
      const robot = rythmeMoyen(partie.historique, 'robot');
      quai.innerHTML = `<div class="message"><h2>${t.reussie(vue.manche)}</h2><p>${t.reussieTexte(vue.manche)}`
        + `${vous !== null && robot !== null ? ` ${t.rythmes(vous, robot)}` : ''}</p></div>`
        + `<button type="button" class="action" id="suivante">${t.suivante(vue.manche + 1)}</button>`;
      id('suivante').onclick = manche;
    } else {
      quai.innerHTML = `<p class="consigne">${consigne()}</p>`
        + `<div class="main" role="group" aria-label="${t.main}">${main.map((c, i) => carteHtml(c, i === 0 && !vue.faute)).join('')}</div>`
        + `<p class="touche">${main.length && !vue.faute ? t.espace : ''}</p>`;
      const bouton = id('jouer');
      if (bouton) bouton.onclick = poser;
    }
    if (avaitFocus) quai.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }

  function dessinerBarre(): void {
    document.documentElement.lang = langue;
    document.title = t.titre;
    const { manche: n } = partie.vue();
    const marque = id('manche');
    marque.hidden = ecran !== 'jeu';
    marque.innerHTML = `<span>${t.manche(n)}</span><span class="marques" aria-hidden="true">${
      Array.from({ length: MAX_MANCHES }, (_, i) => `<i class="${i < partie.reussies ? 'faite' : i === n - 1 ? 'encours' : ''}"></i>`).join('')}</span>`;
    const son = id('bouton-son');
    son.setAttribute('aria-label', t.son(sonActif()));
    son.title = t.son(sonActif());
    son.classList.toggle('muet', !sonActif());
    const boutonPause = id('bouton-pause');
    boutonPause.hidden = ecran !== 'jeu' || partie.vue().phase !== 'manche' || partie.vue().enPause;
    boutonPause.setAttribute('aria-label', t.pause);
    boutonPause.title = t.pause;
    const boutonLangue = id('bouton-langue');
    boutonLangue.textContent = langue === 'fr' ? 'EN' : 'FR';
    boutonLangue.setAttribute('aria-label', t.langue);
    boutonLangue.title = t.langue;
  }

  function dessinerFin(): void {
    const vue = partie.vue();
    const gagnee = vue.phase === 'gagnee';
    feuille.innerHTML = `<div class="papier"><div class="verdict ${gagnee ? '' : 'rate'}">`
      + `<h1 tabindex="-1" id="verdict">${gagnee ? t.gagnee : t.perdue(vue.manche)}</h1>`
      + `<p>${gagnee ? t.gagneeTexte : t.faute(vue.faute!)}</p>`
      + `<div class="boutons"><button type="button" class="action" id="rejouer">${t.rejouer}</button>`
      + `<button type="button" class="discret" id="accueil">${t.accueil}</button></div>`
      + `<p class="record">${partie.reussies || lire('record') ? t.record(Number(lire('record') ?? 0)) : ''}</p></div>`
      + `<figure id="trace"></figure></div>`;
    dessinerFeuille(id('trace'), partie.historique, vue.faute, t);
    id('rejouer').onclick = commencer;
    id('accueil').onclick = () => {
      ecran = 'accueil';
      poses = EXEMPLE;
      toutDessiner();
      id('commencer').focus();
    };
  }

  function toutDessiner(): void {
    document.body.dataset.ecran = ecran;
    feuille.hidden = ecran !== 'fin';
    dessinerBarre();
    dessinerQuai();
    dessinerMer();
    if (ecran === 'fin') dessinerFin();
  }

  // --- Déroulement -----------------------------------------------------------

  function commencer(): void {
    preparerSon();
    partie = new Partie({ ...options, observations, surPose: recevoir });
    ecran = 'jeu';
    void manche();
  }

  async function manche(): Promise<void> {
    preparerSon();
    const enCours = partie;
    partie.distribuer();
    const vue = partie.vue();
    main = [...vue.main];
    cartesRobot = vue.cartesRobot;
    poses = [];
    pret = false;
    mer.classList.remove('calme');
    toutDessiner();
    id('jouer').focus({ preventScroll: true });
    quai.classList.add('distribue');
    await pause(DISTRIBUTION);
    quai.classList.remove('distribue');
    if (partie !== enCours) return;
    pret = true;
    partie.lancer();
    if (document.hidden) partie.mettreEnPause();
    dessinerBarre();
    dessinerQuai();
  }

  function poser(): void {
    // Un double appui ne doit pas poser deux cartes.
    if (!pret || performance.now() - dernierePose < 250) return;
    partie.poser();
  }

  function recevoir(pose: Pose): void {
    file.push(pose);
    if (!videEnCours) void viderFile();
  }

  async function viderFile(): Promise<void> {
    videEnCours = true;
    while (file.length) {
      if (file[0].libre) await pause(ENTRE_CARTES_LIBRES);
      montrer(file.shift()!);
      await Promise.resolve(); // le moteur ajoute les cartes libres dans la foulée
    }
    videEnCours = false;
    const { phase } = partie.vue();
    if (phase !== 'manche') await finir();
  }

  function montrer(pose: Pose): void {
    dernierePose = performance.now();
    const source = pose.qui === 'vous' ? quai.querySelector('.carte') : id('balise');
    const depart = source?.getBoundingClientRect();
    if (pose.qui === 'vous') main.shift();
    else cartesRobot--;
    poses = [...poses, pose];
    sonPose(pose.qui, pose.carte);
    dessinerMer();
    dessinerQuai();
    id('annonce').textContent = `${pose.qui === 'vous' ? t.vous : t.leRobot} : ${pose.carte}`;
    const fanion = id('fanions').querySelector<HTMLElement>(`[data-carte="${pose.carte}"]`);
    if (depart && fanion?.animate && !calme()) voler(pose, depart, fanion);
  }

  function voler(pose: Pose, depart: DOMRect, fanion: HTMLElement): void {
    const arrivee = fanion.getBoundingClientRect();
    const carte = document.createElement('span');
    carte.className = `vol ${pose.qui}`;
    carte.textContent = String(pose.carte);
    document.body.append(carte);
    const place = (r: DOMRect, h: number) => (
      `translate(${r.x + r.width / 2 - 40}px, ${r.y + r.height / 2 - 56}px) scale(${h / 112})`);
    const option = { duration: VOL, easing: 'cubic-bezier(.3,.1,.2,1)' };
    carte.animate([{ transform: place(depart, pose.qui === 'vous' ? 112 : 40) }, { transform: place(arrivee, 30) }], option)
      .finished.finally(() => carte.remove());
    fanion.animate([{ opacity: 0 }, { opacity: 0, offset: 0.9 }, { opacity: 1 }], option);
  }

  async function finir(): Promise<void> {
    const { phase } = partie.vue();
    const record = Math.max(partie.reussies, Number(lire('record') ?? 0));
    if (record) ecrire('record', String(record));
    pret = false;
    dessinerBarre();
    await pause(VOL);
    if (phase === 'perdue') {
      sonErreur();
      id('oubliee').textContent = String(partie.vue().faute!.oubliee);
      dessinerQuai();
      mer.classList.add('lame-de-fond');
      quai.inert = true;
      await pause(LAME);
      quai.inert = false;
    } else {
      sonReussite();
      mer.classList.add('calme');
      dessinerQuai();
      quai.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
      id('annonce').textContent = t.reussie(partie.vue().manche);
      if (phase === 'entre') return;
      await pause(CALME);
    }
    ecran = 'fin';
    toutDessiner();
    mer.classList.remove('lame-de-fond', 'calme');
    id('verdict').focus();
    window.scrollTo(0, 0);
  }

  function suspendre(): void {
    if (partie.vue().phase !== 'manche' || partie.vue().enPause) return;
    partie.mettreEnPause();
    dessinerBarre();
    dessinerQuai();
  }

  function reprendre(): void {
    partie.reprendre();
    dessinerBarre();
    dessinerQuai();
    quai.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }

  /** Repère de la première manche : il monte à rythme fixe, sans rien savoir du robot. */
  function placerRepere(): void {
    const vue = partie.vue();
    const visible = ecran === 'jeu' && vue.phase === 'manche' && vue.manche === 1;
    repere.hidden = !visible;
    if (visible) {
      const n = Math.min(MAX_CARTES, (poses.at(-1)?.carte ?? 0) + vue.ecoule / ECHELLE);
      repere.style.transform = `translateY(${y(n).toFixed(1)}px)`;
    }
  }

  function boucle(): void {
    if (signal.aborted) return;
    partie.avancer();
    placerRepere();
    requestAnimationFrame(boucle);
  }

  // --- Événements ------------------------------------------------------------

  id('bouton-pause').onclick = suspendre;
  id('bouton-son').onclick = () => {
    if (basculerSon()) preparerSon();
    dessinerBarre();
  };
  id('bouton-langue').onclick = () => {
    langue = langue === 'fr' ? 'en' : 'fr';
    t = textes[langue];
    ecrire('langue', langue);
    toutDessiner();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) suspendre();
  }, { signal });
  document.addEventListener('keydown', (e) => {
    const surBouton = e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement;
    if (e.repeat && surBouton && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
    if (e.repeat || ecran !== 'jeu') return;
    if (e.key === ' ' && !surBouton) {
      e.preventDefault();
      poser();
    } else if (e.key === 'Escape' || e.key.toLowerCase() === 'p') {
      if (partie.vue().enPause) reprendre();
      else suspendre();
    }
  }, { signal });
  window.addEventListener('resize', () => {
    dessinerMer();
    if (ecran === 'fin') dessinerFeuille(id('trace'), partie.historique, partie.vue().faute, t);
  }, { signal });

  toutDessiner();
  requestAnimationFrame(boucle);
  return () => fin.abort();
}
