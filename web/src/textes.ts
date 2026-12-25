import type { Etoile, Faute } from './partie';
import { MAX_LECON, MAX_MANCHES, type Gain, type Nuit } from './regles';

export type Langue = 'fr' | 'en';

const s1 = (x: number) => x.toFixed(1);
const s2 = (x: number) => x.toFixed(2);
const parties = (...p: (string | false)[]) => p.filter(Boolean).join(', ');
const vf = (t: string) => t.replace('.', ',');
const liste = (n: readonly number[], et: string, article = '') => {
  const m = n.map((c) => article + c);
  return m.length < 2 ? m[0] : `${m.slice(0, -1).join(', ')} ${et} ${m.at(-1)}`;
};

// Une partie dure une nuit : la manche 1 commence à 22 h, la dernière à 5 h.
const HEURES_FR = ['22 h', '23 h', 'Minuit', '1 h', '2 h', '3 h', '4 h', '5 h'];
const HEURES_EN = ['10 pm', '11 pm', 'Midnight', '1 am', '2 am', '3 am', '4 am', '5 am'];

export const textes = {
  fr: {
    titre: 'The Mind, une nuit avec le robot',
    description: "Jeu coopératif dans le navigateur\u00a0: vous et un robot posez vos cartes dans l'ordre, sans parler.",
    accroche: "Posez toutes vos cartes dans l'ordre, à deux, sans dire un mot. Le robot ne vous donne qu'un indice\u00a0: le temps qu'il laisse passer.",
    commencer: "S'asseoir à la table",
    noire: 'Nuit noire',
    noireTexte: 'Nuit noire\u00a0: lampe éteinte, deux bougies, aucune étoile.',
    nuit: { claire: 'Rallumer la lampe', noire: 'Tenter la nuit noire' } as Record<Nuit, string>,
    record: (nuit: Nuit, n: number, fautes: number | null) => `${nuit === 'noire' ? 'Votre meilleure nuit noire' : 'Votre meilleure nuit'}\u00a0: ${n === MAX_MANCHES ? `jusqu'au matin${fautes === null ? '' : fautes ? `, ${fautes} faute${fautes > 1 ? 's' : ''}` : ', sans faute'}` : `${n} manche${n > 1 ? 's' : ''} sur ${MAX_MANCHES}`}.`,
    souvenir: (s: number) => `Le robot se souvient de votre rythme\u00a0: ${vf(s1(s))}\u00a0s pour dix points d'écart.`,
    oublier: 'Lui faire oublier',
    source: 'Code source et version C',
    mention: "Projet étudiant, sans lien avec l'éditeur du jeu de société The Mind.",
    manche: (n: number) => `${HEURES_FR[n - 1]}, manche ${n} sur ${MAX_MANCHES}`,
    son: (actif: boolean) => (actif ? 'Couper le son' : 'Activer le son'),
    pause: 'Mettre en pause',
    langue: 'Switch to English',
    poserCarte: (c: number) => `Poser le ${c}`,
    etoile: (n: number) => `<span class="long">Lancer une étoile</span><span class="court">Étoile</span> (${n})`,
    etat: (niveau: number, robot: number, vies: number) => `Dernière carte\u00a0: ${niveau || 'aucune'}. Cartes du robot\u00a0: ${robot}. Vies\u00a0: ${vies}.`,
    lecon: (c: number) => `Le robot a une carte lui aussi, entre 1 et ${MAX_LECON}. Comptez jusqu'à ${c}, puis posez la vôtre, sauf s'il joue avant.`,
    lecon2: "Plus de compteur, et des cartes jusqu'à 50. Plus l'écart est grand, plus on attend.",
    juste: (c: number) => `${c - 1}, puis ${c}\u00a0: à un point près.`,
    leconEtoile: "Un doute\u00a0? Une étoile fait tomber la plus petite carte de chacun.",
    compte: 'Comptez',
    plusRien: 'Votre main est vide. Le robot pose le reste.',
    etoileLancee: ({ vous, robot }: Etoile) => `Vous défaussez le ${vous}, le robot le ${robot}.`,
    reussie: (n: number) => `Manche ${n} réussie`,
    gain: (g: Gain) => (g === 'vie' ? 'Vous gagnez une vie\u00a0: une bougie de plus sur la table.' : g === 'etoile' ? 'Vous gagnez une étoile.' : ''),
    bilanManche: (fautes: number, justes: number) => `${parties(fautes ? `${fautes} faute${fautes > 1 ? 's' : ''}` : 'Pas de faute', justes > 0 && `${justes === 1 ? 'une' : justes} fois à un point près`)}.`,
    suivante: (n: number) => `${HEURES_FR[n - 1]}\u00a0: ${n} cartes chacun`,
    enPause: 'Partie en pause',
    enPauseTexte: 'Le robot attend aussi.',
    reprendre: 'Reprendre',
    gagnee: 'Le jour se lève',
    gagneeTexte: (fautes: number) => `Huit manches et ${fautes ? `${fautes} faute${fautes > 1 ? 's' : ''}` : 'pas une seule faute'}. Vous avez tenu toute la nuit.`,
    perdue: (n: number) => `La dernière bougie s'éteint à la manche ${n}`,
    faute: ({ pose, oubliees, manque }: Faute) => (pose.qui === 'vous'
      ? `Trop tôt\u00a0: le robot avait encore ${liste(oubliees, 'et', 'le ')}.${manque === null ? '' : manque < 0.1 ? ` Il allait poser le ${oubliees[0]}.` : ` Il allait poser le ${oubliees[0]} dans ${vf(s1(manque))}\u00a0s.`}`
      : `Le robot a joué trop tôt\u00a0: vous aviez encore ${liste(oubliees, 'et', 'le ')}. Il retient que vous attendez plus longtemps.`),
    justes: (n: number) => `${n === 1 ? 'Une' : n} fois, vos cartes se sont suivies à un point près.`,
    heure: (n: number, fautes: number, perdue: boolean) => `${HEURES_FR[n - 1]}\u00a0: ${parties(perdue ? 'manche perdue' : 'manche tenue', fautes > 0 && `${fautes} faute${fautes > 1 ? 's' : ''}`)}`,
    heureVide: (n: number) => `${HEURES_FR[n - 1]}\u00a0: pas jouée`,
    heureCourte: (n: number) => ['22 h', '23 h', '0 h', '1 h', '2 h', '3 h', '4 h', '5 h'][n - 1],
    feuille: 'Voir nos rythmes',
    axeX: 'écart avec la carte précédente, en points',
    axeY: 'attente, en secondes',
    vous: 'vous',
    leRobot: 'le robot',
    parPoint: (r: number) => `${vf(s2(r))}\u00a0s par point`,
    trop: (c: number) => `le ${c}, trop tôt`,
    vide: "Aucune attente à comparer pour l'instant.",
    lecture: 'Quand les deux droites se superposent, vous attendez au même rythme. Le robot garde le vôtre pour la prochaine partie.',
    appris: (v: number, avant: number, apres: number) => `Quand l'ordre était bon, vous attendiez ${vf(s1(v))}\u00a0s pour dix points d'écart. ${s1(avant) === s1(apres) ? `Le robot en est resté à ${vf(s1(apres))}\u00a0s.` : `Le robot est passé de ${vf(s1(avant))} à ${vf(s1(apres))}\u00a0s en vous observant.`}`,
    rejouer: 'Rejouer',
    accueil: "Quitter la table",
  },
  en: {
    titre: 'The Mind, a night with the robot',
    description: 'A cooperative browser game: you and a robot play your cards in order, without talking.',
    accroche: 'Play all your cards in order, together, without a word. The robot gives you one clue: how long it waits.',
    commencer: 'Sit at the table',
    noire: 'Dark night',
    noireTexte: 'Dark night: lamp off, two candles, no stars.',
    nuit: { claire: 'Turn the lamp back on', noire: 'Try the dark night' } as Record<Nuit, string>,
    record: (nuit: Nuit, n: number, fautes: number | null) => `${nuit === 'noire' ? 'Your best dark night' : 'Your best night'}: ${n === MAX_MANCHES ? `until morning${fautes === null ? '' : fautes ? `, ${fautes} mistake${fautes > 1 ? 's' : ''}` : ', no mistakes'}` : `${n} round${n > 1 ? 's' : ''} out of ${MAX_MANCHES}`}.`,
    souvenir: (s: number) => `The robot remembers your pace: ${s1(s)} s for a gap of ten.`,
    oublier: 'Make it forget',
    source: 'Source code and C version',
    mention: 'Student project, not affiliated with the publisher of the board game The Mind.',
    manche: (n: number) => `${HEURES_EN[n - 1]}, round ${n} of ${MAX_MANCHES}`,
    son: (actif: boolean) => (actif ? 'Mute sound' : 'Turn sound on'),
    pause: 'Pause',
    langue: 'Passer en français',
    poserCarte: (c: number) => `Play the ${c}`,
    etoile: (n: number) => `<span class="long">Throw a star</span><span class="court">Star</span> (${n})`,
    etat: (niveau: number, robot: number, vies: number) => `Last card: ${niveau || 'none'}. Robot cards: ${robot}. Lives: ${vies}.`,
    lecon: (c: number) => `The robot has a card too, between 1 and ${MAX_LECON}. Count up to ${c}, then play yours, unless it plays first.`,
    lecon2: 'No more counter, and cards up to 50. The wider the gap, the longer you wait.',
    juste: (c: number) => `${c - 1}, then ${c}: one point apart.`,
    leconEtoile: 'Not sure? A star discards the lowest card in each hand.',
    compte: 'Count',
    plusRien: 'Your hand is empty. The robot plays the rest.',
    etoileLancee: ({ vous, robot }: Etoile) => `You discard ${vous}, the robot discards ${robot}.`,
    reussie: (n: number) => `Round ${n} cleared`,
    gain: (g: Gain) => (g === 'vie' ? 'You gain a life: one more candle on the table.' : g === 'etoile' ? 'You gain a star.' : ''),
    bilanManche: (fautes: number, justes: number) => `${parties(fautes ? `${fautes} mistake${fautes > 1 ? 's' : ''}` : 'No mistakes', justes > 0 && `${justes === 1 ? 'once' : `${justes} times`} one point apart`)}.`,
    suivante: (n: number) => `${HEURES_EN[n - 1]}: ${n} cards each`,
    enPause: 'Game paused',
    enPauseTexte: 'The robot is waiting too.',
    reprendre: 'Resume',
    gagnee: 'The sun is up',
    gagneeTexte: (fautes: number) => `Eight rounds and ${fautes ? `${fautes} mistake${fautes > 1 ? 's' : ''}` : 'not a single mistake'}. You made it through the night.`,
    perdue: (n: number) => `The last candle goes out in round ${n}`,
    faute: ({ pose, oubliees, manque }: Faute) => (pose.qui === 'vous'
      ? `Too early: the robot still held ${liste(oubliees, 'and')}.${manque === null ? '' : manque < 0.1 ? ` It was about to play the ${oubliees[0]}.` : ` It was going to play the ${oubliees[0]} in ${s1(manque)} s.`}`
      : `The robot played too early: you still held ${liste(oubliees, 'and')}. It notes that you wait longer.`),
    justes: (n: number) => `Your cards followed each other one point apart ${n === 1 ? 'once' : `${n} times`}.`,
    heure: (n: number, fautes: number, perdue: boolean) => `${HEURES_EN[n - 1]}: ${parties(perdue ? 'round lost' : 'round cleared', fautes > 0 && `${fautes} mistake${fautes > 1 ? 's' : ''}`)}`,
    heureVide: (n: number) => `${HEURES_EN[n - 1]}: not played`,
    heureCourte: (n: number) => ['10 pm', '11 pm', '12 am', '1 am', '2 am', '3 am', '4 am', '5 am'][n - 1],
    feuille: 'See our pacing',
    axeX: 'gap from the previous card, in points',
    axeY: 'wait, in seconds',
    vous: 'you',
    leRobot: 'the robot',
    parPoint: (r: number) => `${s2(r)} s per point`,
    trop: (c: number) => `the ${c}, too early`,
    vide: 'No waits to compare yet.',
    lecture: 'When the two lines overlap, you wait at the same pace. The robot keeps yours for the next game.',
    appris: (v: number, avant: number, apres: number) => `When the order was right, you waited ${s1(v)} s for a gap of ten. ${s1(avant) === s1(apres) ? `The robot stayed at ${s1(apres)} s.` : `The robot went from ${s1(avant)} to ${s1(apres)} s by watching you.`}`,
    rejouer: 'Play again',
    accueil: 'Leave the table',
  },
} as const;
