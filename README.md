# The Mind — jeu de cartes coopératif en réseau, avec un joueur robot

[![CI](https://github.com/yanimohellebi26/the_mind/actions/workflows/ci.yml/badge.svg)](https://github.com/yanimohellebi26/the_mind/actions/workflows/ci.yml)

> **In English.** In The Mind, players lay their cards in ascending order without speaking: the only clue is how long each one waits. The original version is a networked game in C with a robot player, and a second one runs in the browser. The robot learns its partner's pace and wins 38.0% of simulated games, against 11.6% with a fixed rule. A plain average of the pace does as well (38.3%), so the learned model brings nothing extra. [Play against it](https://the-mind-maree.vercel.app).

**Jouer dans le navigateur : <https://the-mind-maree.vercel.app>**

Implémentation en C du jeu de cartes coopératif *The Mind* : un serveur TCP multithread, un client console
pour les humains et un joueur robot doté d'une interface SDL2. Avant chaque carte, le robot demande à un
modèle XGBoost combien de secondes attendre, selon l'écart entre les cartes et le rythme observé chez l'autre
joueur ; le modèle est appelé depuis le C par l'interpréteur Python embarqué.

Dans *The Mind*, les joueurs doivent poser toutes leurs cartes dans l'ordre croissant sans se parler :
le seul signal est le temps que chacun laisse passer avant de jouer. Le projet sert de terrain pour la
programmation système (sockets, threads, synchronisation) et pour apprendre ce « bon moment » à une machine.

La version C est l'original. Une version Web en TypeScript (`web/`) en reprend les règles et le robot, pour essayer
le jeu sans ouvrir trois terminaux : une table en 3D, le robot assis en face, et une nuit à tenir. Projet étudiant, sans lien avec l'éditeur du jeu de société *The Mind*.

![Version Web : le robot assis de l'autre côté de la table tient ses cartes, le pupitre attend la première carte, votre main est au premier plan et les bougies comptent les vies](mind/docs/version-web.png)

*Version Web : les bougies sont les vies, la nuit avance derrière la fenêtre à chaque manche.*

![Fenêtre SDL2 du robot : l'échelle de marée, les cartes déjà posées de chaque côté et la main du robot, sa prochaine carte en orange](mind/docs/partie-robot.png)

*Fenêtre du robot dans la version C, capturée pendant la partie jouée par la CI.*

## Règles de la version C

- 2 joueurs ; à chaque manche, les cartes sont tirées sans remise entre 1 et 50.
- Une partie compte 5 manches ; à la manche *n*, chaque joueur reçoit *n* cartes.
- Une carte posée avant une plus petite fait perdre la manche, et la partie s'arrête là.
- Une session enchaîne 2 parties ; le serveur écrit ensuite les statistiques, le classement et, si gnuplot
  et pdflatex sont installés, un rapport PDF.

## Architecture

```mermaid
flowchart LR
  subgraph Clients
    H["joueur_humain<br/>console"]
    subgraph R["joueur_robot (C)"]
      UI["interface.c<br/>SDL2 + SDL_ttf"]
      PY["Python embarqué<br/>decision.predict()"]
    end
  end
  S["serveur<br/>1 thread par joueur<br/>mutex + variable de condition"]
  H <-->|TCP| S
  R <-->|TCP| S
  PY --> M[("modele_entrainement.joblib<br/>XGBoost")]
  subgraph Entrainement["Entraînement (scripts/)"]
    SIM["simulation.py<br/>parties avec horloge"] --> TR["training.py"]
  end
  TR --> M
  S --> ST[("data/stats.txt<br/>data/classement.txt")]
  ST --> REP["generate_report.sh<br/>gnuplot + pdflatex"] --> PDF[("data/rapport.pdf")]
```

**Serveur** (`src/serveur.c`). Il accepte les deux joueurs, puis lance un thread par connexion. Chaque thread
distribue les cartes de son joueur, reçoit ses cartes posées et les diffuse aux autres avec le nom de
l'auteur. Un compteur protégé par mutex et une variable de condition font attendre tous les threads jusqu'à
ce que toutes les cartes de la manche soient posées ; le dernier thread arrivé juge l'ordre et réveille les
autres. À la fin de la session, le serveur calcule par partie le nombre de manches réussies, la carte qui a
causé l'échec et le temps de réaction (délai entre la distribution et la pose de chaque carte), puis lance
`scripts/generate_report.sh` (graphiques gnuplot et rapport LaTeX) et `scripts/scriptClassement.sh`. Si un joueur
quitte la partie, l'autre reçoit `PERDU`, `FIN` puis `FINS` : la session s'arrête là et ses statistiques sont écrites.

**Joueur robot** (`src/joueur_robot.c`, `src/interface.c`). Deux threads : l'un reçoit les messages du
serveur et met à jour la fenêtre SDL2 redimensionnable (sa main, la suite des cartes posées, le nombre de cartes
de l'autre joueur) et mesure les attentes de l'autre joueur ; l'autre thread choisit sa plus petite
carte, appelle `decision.predict(derniere_carte, plus_petite_carte, somme_delais, somme_ecarts, n)` par l'API C
de Python, attend le temps prédit, puis joue. Si l'autre joueur pose une carte entre-temps, une variable de
condition le réveille et il refait son choix.

**Joueur humain** (`src/joueur_humain.c`). Client console : il affiche la main et les cartes posées par
les autres, et n'accepte que des valeurs présentes dans la main.

### Protocole

Messages TCP échangés pendant une manche (les cartes de la main sont des `int` natifs de 4 octets, le
reste est du texte). Les messages n'ont pas de délimiteur : le serveur les espace d'une seconde pour que
chaque `recv` des clients en lise un seul.

```mermaid
sequenceDiagram
  participant J as Joueur
  participant S as Serveur
  participant A as Autre joueur
  J->>S: nom, puis nombre de parties
  S->>J: DEBUT
  S->>J: SIGNAL, numéro de manche n, puis n cartes
  J->>S: "17" (carte posée)
  S->>A: "17", puis le nom du joueur
  Note over S: toutes les cartes posées : le serveur juge l'ordre
  S->>J: GAGNE (après la 5e manche) ou PERDU
  S->>J: FIN (fin de partie), puis FINS (fin de session)
```

## Installation (Linux)

```bash
# Compilateur ; SDL2 et en-têtes Python pour le robot
sudo apt install build-essential pkg-config libsdl2-dev libsdl2-ttf-dev python3-dev
# Facultatif : rapport PDF de fin de session
sudo apt install gnuplot texlive-latex-base

git clone https://github.com/yanimohellebi26/the_mind.git
cd the_mind/mind
make            # bin/serveur, bin/joueur_humain, bin/joueur_robot
make console    # variante sans SDL2 ni Python : serveur et joueur humain seulement
```

Le robot embarque l'interpréteur Python du système, celui de `python3-dev`. Installez les dépendances
dans un environnement virtuel créé avec ce même Python, puis indiquez au robot où les trouver :

```bash
/usr/bin/python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
export PYTHONPATH="$(.venv/bin/python -c 'import sysconfig; print(sysconfig.get_path("purelib"))')"
```

## Lancer une partie

Le serveur et le robot se lancent depuis `mind/bin` : le serveur écrit dans `../data` et appelle
`../scripts`, le robot importe `../src/decision.py`.

```bash
cd mind/bin
./serveur                 # terminal 1
./joueur_humain           # terminal 2 : votre nom, puis tapez la valeur de la carte à poser
./joueur_robot            # terminal 3 (avec le PYTHONPATH ci-dessus) : ouvre la fenêtre de la table
```

Deux joueurs humains peuvent aussi jouer ensemble, dans deux terminaux.

| Variable | Rôle | Défaut |
|---|---|---|
| `THE_MIND_PORT` | port TCP du serveur et des clients | `8080` |
| `THE_MIND_HOTE` | adresse IPv4 du serveur, côté clients | `127.0.0.1` |
| `THE_MIND_SRC` | dossier de `decision.py`, côté robot | `../src` |
| `THE_MIND_MODELE` | modèle à charger | `scripts/modele_entrainement.joblib` |

Pour réentraîner le modèle : `make modele` (quelques secondes sur CPU). `make evaluer` refait les mesures
ci-dessous, `make donnees` écrit les décisions simulées dans un CSV.

## Version Web

```bash
cd web
npm ci
npm run dev       # http://localhost:5173
npm test          # moteur, robot et affichage
npm run build     # dist/, fichiers statiques
```

- **Même robot.** Les entrées du modèle sont arrondies sur une grille, donc toutes ses décisions tiennent dans une
  table : `make table` (dans `mind/`) l'écrit dans `web/src/robot-table.json`. Un test compare 300 délais à ceux de
  `decision.predict`.
- **Règles plus proches du jeu de société.** Huit manches au lieu de cinq, trois vies et une étoile au départ. Une carte
  posée trop tôt coûte une vie et fait défausser les cartes oubliées, puis la manche continue. Une étoile défausse la
  plus petite carte de chacun. Les manches 2 et 5 donnent une étoile, les manches 3 et 6 une vie. Les cartes vont
  de 1 à 50 dès la deuxième manche, l'intervalle appris par le modèle, et le temps est accéléré (0,4 s pour 1 s du modèle).
- **Scène en 3D** avec three.js : la pièce, le robot et ses bras articulés, les cartes et leurs dessins sont construits
  par le code, sans image ni modèle importé. La définition baisse d'elle-même sur une machine lente. Sans WebGL, la
  partie se joue avec les boutons et les textes.
- **Le délai du robot reste secret.** Le moteur ne le donne pas à l'affichage. Un test joue la même manche avec
  deux robots de délais différents et vérifie que la page, les sons et les ordres donnés à la scène 3D sont
  identiques tant qu'aucun n'a joué.
- **Une faute s'explique.** Les cartes oubliées se montrent à côté de celle qui les a devancées. Si vous étiez en avance,
  le jeu dit combien de temps il manquait ; le délai n'est donné qu'une fois la carte du robot défaussée.
- **À un point près.** Quand deux cartes qui se suivent viennent des deux joueurs, les ronds de la table s'éclairent et
  le robot souffle. Pendant l'attente, son regard se promène au hasard, sans lien avec ses cartes.
- **Souvenir du rythme.** Le robot garde votre rythme d'une visite à l'autre, dans le navigateur ; l'accueil l'affiche et
  permet de l'effacer. Les parties passées comptent pour dix cartes au plus, et un rythme extrême est ramené dans des bornes.
- **Nuit noire.** Une seconde façon de jouer, lampe éteinte, avec deux vies et aucune étoile. Son record est à part.
- La première manche affiche un compteur au bon rythme et ne tire que des cartes de 1 à 20 ; le compteur disparaît
  ensuite. La feuille de fin montre la nuit heure par heure et ce que le robot a retenu de votre rythme ; un graphique
  facultatif trace l'attente de chaque carte selon son écart. La partie se met en pause quand l'onglet
  est masqué.

## Tests

```bash
cd mind
python3 -m pip install -r requirements-dev.txt
make test
```

- `tests/test_serveur.c` : fonctions du serveur, sans réseau. Les cartes distribuées sont toutes
  différentes et comprises entre 1 et 50 ; une manche est perdue dès qu'une carte précède une plus
  petite ; le nombre de parties demandé par un client est borné (il dimensionne les tableaux de
  statistiques).
- `tests/test_decision.py` : le délai suit l'écart entre les cartes et le rythme observé, et le modèle est
  trouvé quel que soit le dossier courant.
- `tests/test_simulation.py` : cohérence des parties simulées ; le modèle fourni gagne plus souvent que la
  règle fixe face à un partenaire au rythme inconnu.
- `tests/test_partie.py` : parties complètes contre le vrai `bin/serveur` avec des clients qui parlent le
  protocole. Une partie jouée dans l'ordre est gagnée en 5 manches, avec des temps de réaction en secondes
  réelles ; une carte posée trop tôt fait perdre ; le client console `joueur_humain` joue deux parties de
  bout en bout. Quand un joueur part en pleine manche, l'autre est prévenu et le serveur se termine normalement.
  Le serveur espace ses envois d'une seconde : ces tests durent environ 3 minutes.
  Une partie contre le vrai `joueur_robot` s'y ajoute si `make` l'a compilé et qu'un écran est disponible
  (sinon elle est ignorée) : le robot doit poser toute sa main, de la plus petite carte à la plus grande.

- `tests/test_interface.c` (`make test-interface`) : dessine la fenêtre du robot sans écran, en trois tailles, et
  vérifie que l'eau atteint la dernière carte posée.

La CI GitHub Actions lance ruff et ces tests, ceux de la version Web, puis compile le robot et joue la partie contre
lui sous Xvfb.

## Le modèle du robot : ce qu'il apprend, et ses limites

Le modèle est un `XGBRegressor` (150 arbres, profondeur 4). Ses entrées : l'écart entre la plus petite carte du
robot et la dernière posée, le rythme moyen observé chez l'autre joueur (secondes d'attente par point d'écart) et
le nombre d'observations. Il prédit le rythme réel de ce joueur ; le robot attend ce rythme multiplié par l'écart.
Il s'entraîne sur 20 000 parties simulées par passe, en deux passes, dont la seconde rejoue les décisions du
premier modèle.

Le premier modèle du projet était entraîné sur des délais tirés au hasard entre 1 et 15 s : il attendait environ
8 s dans tous les cas. Voici la part de parties gagnées (5 manches sans erreur), avec 20 000 parties par mesure et
l'intervalle de confiance à 95 % :

| Rythme du partenaire | Ancien modèle | Règle « 1 s par point » | Moyenne du rythme observé | Nouveau modèle |
|---|---|---|---|---|
| rapide, 0,5 s par point | 0,0 % | 0,5 % [0,4 ; 0,6] | 36,9 % [36,2 ; 37,5] | 35,0 % [34,3 ; 35,7] |
| moyen, 1 s par point | 0,1 % | 57,5 % [56,8 ; 58,1] | 51,2 % [50,5 ; 51,9] | 49,6 % [48,9 ; 50,3] |
| lent, 2 s par point | 0,0 % | 0,5 % [0,4 ; 0,6] | 31,0 % [30,4 ; 31,7] | 33,4 % [32,8 ; 34,1] |
| **inconnu, de 1/3 à 3 s** | **0,0 %** | **11,6 %** [11,2 ; 12,1] | **38,3 %** [37,6 ; 38,9] | **38,0 %** [37,3 ; 38,7] |

Ces chiffres suivent les règles de la version C, sans vies ni étoiles. Ce qu'ils disent, et ne disent pas :

- **Les partenaires sont simulés.** Ils attendent « rythme × écart » avec 15 % de bruit et gardent le même rythme
  toute la partie. Aucune partie humaine n'a servi à l'entraînement ni à la mesure.
- S'adapter au rythme de l'autre triple le taux de victoire par rapport à la règle fixe quand ce rythme est
  inconnu. Si le partenaire suit exactement 1 s par point, la règle fixe reste meilleure.
- **XGBoost n'apporte rien de mesurable face à une simple moyenne du rythme observé** : les deux intervalles se
  recouvrent. Le gain vient de l'observation du partenaire, pas du modèle.
- Avec 30 % de bruit, le nouveau modèle tombe à 14,9 % et la règle fixe à 6,2 %.
- La mesure porte sur les décisions seules. Le vrai serveur ajoute jusqu'à 2 s pour relayer une carte, donc deux
  cartes très proches restent difficiles à départager dans la version C.

## Structure du dépôt

```
web/                       version Web : moteur, robot, affichage, sons (TypeScript, Vite)
mind/
├── Makefile               make, make console, make test, make modele, make evaluer, make table
├── include/               en-têtes ; reseau.h : port et hôte du jeu
├── src/
│   ├── serveur.c          serveur TCP multithread, statistiques
│   ├── joueur_humain.c    client console
│   ├── joueur_robot.c     client robot : Python embarqué, threads d'envoi et de réception
│   ├── interface.c        rendu SDL2 de la table
│   └── decision.py        prédiction du délai par le modèle
├── scripts/
│   ├── simulation.py      parties simulées avec horloge et partenaire au rythme inconnu
│   ├── training.py        entraîne et sauvegarde modele_entrainement.joblib
│   ├── evaluer.py         taux de victoire par stratégie, avec intervalle de confiance
│   ├── exporter_table.py  décisions du modèle en JSON, pour la version Web
│   ├── ancien_modele.json prédictions du premier modèle, pour la comparaison
│   ├── analyse.py         nuage de points des attentes simulées
│   ├── generate_report.sh graphiques gnuplot et rapport LaTeX de fin de session
│   └── scriptClassement.sh tri du classement
├── assets/polices/        Barlow et Barlow Condensed
├── data/                  rapport.tex, modèle du rapport ; le serveur y écrit les statistiques et le classement (non suivis)
└── tests/                 tests C, tests Python et parties de bout en bout
```

## Technologies

C (gnu11) · sockets TCP · pthreads · SDL2 / SDL_ttf · API C de Python · Python · pandas · XGBoost ·
scikit-learn · gnuplot · LaTeX · pytest · TypeScript · three.js · Vite · Vitest · Web Audio

## Licence

[MIT](LICENSE) pour le code. Polices Barlow et Barlow Condensed de Jeremy Tribby, sous licence
[OFL](mind/assets/polices/OFL.txt).
