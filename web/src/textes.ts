import type { Etoile, Faute } from './partie';
import { MAX_MANCHES, type Gain } from './regles';

export type Langue = 'fr' | 'en';

const s1 = (x: number) => x.toFixed(1);
const s2 = (x: number) => x.toFixed(2);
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
    record: (n: number) => (n === MAX_MANCHES ? 'Vous avez déjà tenu jusqu’au matin.' : `Votre meilleure nuit\u00a0: ${n} manche${n > 1 ? 's' : ''} sur ${MAX_MANCHES}.`),
    source: 'Code source et version C',
    mention: "Projet étudiant, sans lien avec l'éditeur du jeu de société The Mind.",
    manche: (n: number) => `${HEURES_FR[n - 1]}, manche ${n} sur ${MAX_MANCHES}`,
    son: (actif: boolean) => (actif ? 'Couper le son' : 'Activer le son'),
    pause: 'Mettre en pause',
    langue: 'Switch to English',
    poserCarte: (c: number) => `Poser le ${c}`,
    etoile: (n: number) => `Lancer une étoile (${n})`,
    etat: (niveau: number, robot: number, vies: number) => `Dernière carte\u00a0: ${niveau || 'aucune'}. Cartes du robot\u00a0: ${robot}. Vies\u00a0: ${vies}.`,
    lecon: (c: number) => `Votre carte est le ${c}. Comptez jusqu'à elle, puis posez-la, sauf si le robot joue avant vous.`,
    lecon2: "Plus de compteur, maintenant. Plus l'écart est grand, plus on attend.",
    leconEtoile: "Un doute\u00a0? Une étoile fait tomber la plus petite carte de chacun.",
    compte: 'Comptez',
    plusRien: 'Votre main est vide. Le robot pose le reste.',
    etoileLancee: ({ vous, robot }: Etoile) => `Vous défaussez le ${vous}, le robot le ${robot}.`,
    reussie: (n: number) => `Manche ${n} réussie`,
    gain: (g: Gain) => (g === 'vie' ? 'Vous gagnez une vie\u00a0: une bougie de plus sur la table.' : g === 'etoile' ? 'Vous gagnez une étoile.' : "Toutes les cartes sont sur la table."),
    suivante: (n: number) => `${HEURES_FR[n - 1]}\u00a0: ${n} cartes chacun`,
    enPause: 'Partie en pause',
    enPauseTexte: 'Le robot attend aussi.',
    reprendre: 'Reprendre',
    gagnee: 'Le jour se lève',
    gagneeTexte: (fautes: number) => `Huit manches et ${fautes ? `${fautes} faute${fautes > 1 ? 's' : ''}` : 'pas une seule faute'}. Vous avez tenu toute la nuit.`,
    perdue: (n: number) => `La dernière bougie s'éteint à la manche ${n}`,
    faute: ({ pose, oubliees }: Faute) => (pose.qui === 'vous'
      ? `Trop tôt\u00a0: le robot avait encore ${liste(oubliees, 'et', 'le ')}.`
      : `Le robot a joué trop tôt\u00a0: vous aviez encore ${liste(oubliees, 'et', 'le ')}.`),
    feuille: 'Voir nos rythmes',
    axeX: 'écart avec la carte précédente, en points',
    axeY: 'attente, en secondes',
    vous: 'vous',
    leRobot: 'le robot',
    parPoint: (r: number) => `${vf(s2(r))}\u00a0s par point`,
    trop: (c: number) => `le ${c}, trop tôt`,
    vide: "Aucune attente à comparer pour l'instant.",
    lecture: 'Quand les deux droites se superposent, vous attendez au même rythme. Le robot garde le vôtre pour la prochaine partie.',
    proche: (v: number, r: number) => `Vous attendiez ${vf(s1(v * 10))}\u00a0s pour dix points d'écart, le robot ${vf(s1(r * 10))}\u00a0s.`,
    rejouer: 'Rejouer',
    accueil: "Quitter la table",
  },
  en: {
    titre: 'The Mind, a night with the robot',
    description: 'A cooperative browser game: you and a robot play your cards in order, without talking.',
    accroche: 'Play all your cards in order, together, without a word. The robot gives you one clue: how long it waits.',
    commencer: 'Sit at the table',
    record: (n: number) => (n === MAX_MANCHES ? 'You have already made it to morning.' : `Your best night: ${n} round${n > 1 ? 's' : ''} out of ${MAX_MANCHES}.`),
    source: 'Source code and C version',
    mention: 'Student project, not affiliated with the publisher of the board game The Mind.',
    manche: (n: number) => `${HEURES_EN[n - 1]}, round ${n} of ${MAX_MANCHES}`,
    son: (actif: boolean) => (actif ? 'Mute sound' : 'Turn sound on'),
    pause: 'Pause',
    langue: 'Passer en français',
    poserCarte: (c: number) => `Play the ${c}`,
    etoile: (n: number) => `Throw a star (${n})`,
    etat: (niveau: number, robot: number, vies: number) => `Last card: ${niveau || 'none'}. Robot cards: ${robot}. Lives: ${vies}.`,
    lecon: (c: number) => `Your card is ${c}. Count up to it, then play it, unless the robot plays first.`,
    lecon2: 'No more counter. The wider the gap, the longer you wait.',
    leconEtoile: 'Not sure? A star discards the lowest card in each hand.',
    compte: 'Count',
    plusRien: 'Your hand is empty. The robot plays the rest.',
    etoileLancee: ({ vous, robot }: Etoile) => `You discard ${vous}, the robot discards ${robot}.`,
    reussie: (n: number) => `Round ${n} cleared`,
    gain: (g: Gain) => (g === 'vie' ? 'You gain a life: one more candle on the table.' : g === 'etoile' ? 'You gain a star.' : 'Every card is on the table.'),
    suivante: (n: number) => `${HEURES_EN[n - 1]}: ${n} cards each`,
    enPause: 'Game paused',
    enPauseTexte: 'The robot is waiting too.',
    reprendre: 'Resume',
    gagnee: 'The sun is up',
    gagneeTexte: (fautes: number) => `Eight rounds and ${fautes ? `${fautes} mistake${fautes > 1 ? 's' : ''}` : 'not a single mistake'}. You made it through the night.`,
    perdue: (n: number) => `The last candle goes out in round ${n}`,
    faute: ({ pose, oubliees }: Faute) => (pose.qui === 'vous'
      ? `Too early: the robot still held ${liste(oubliees, 'and')}.`
      : `The robot played too early: you still held ${liste(oubliees, 'and')}.`),
    feuille: 'See our pacing',
    axeX: 'gap from the previous card, in points',
    axeY: 'wait, in seconds',
    vous: 'you',
    leRobot: 'the robot',
    parPoint: (r: number) => `${s2(r)} s per point`,
    trop: (c: number) => `the ${c}, too early`,
    vide: 'No waits to compare yet.',
    lecture: 'When the two lines overlap, you wait at the same pace. The robot keeps yours for the next game.',
    proche: (v: number, r: number) => `You waited ${s1(v * 10)} s for a gap of ten, the robot ${s1(r * 10)} s.`,
    rejouer: 'Play again',
    accueil: 'Leave the table',
  },
} as const;
