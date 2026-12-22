# The Mind — jeu de cartes coopératif en réseau, avec un joueur robot

[![CI](https://github.com/yanimohellebi26/the_mind/actions/workflows/ci.yml/badge.svg)](https://github.com/yanimohellebi26/the_mind/actions/workflows/ci.yml)

Implémentation en C du jeu de cartes coopératif *The Mind* : un serveur TCP multithread, un client console
pour les humains et un joueur robot doté d'une interface SDL2. Avant chaque carte, le robot demande à un
modèle XGBoost combien de secondes attendre ; le modèle est appelé depuis le C par l'interpréteur Python
embarqué.

Dans *The Mind*, les joueurs doivent poser toutes leurs cartes dans l'ordre croissant sans se parler :
le seul signal est le temps que chacun laisse passer avant de jouer. Le projet sert de terrain pour la
programmation système (sockets, threads, synchronisation) et pour une première tentative d'apprendre ce
« bon moment » à une machine.

![Fenêtre du robot au début de la manche 5 : ses cinq cartes face visible, celles de l'autre joueur face cachée, et au centre la dernière carte posée](mind/docs/partie-robot.png)

*Fenêtre du robot au début de la manche 5, capturée pendant la partie jouée par la CI.*

## Règles de cette version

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
    SIM["simulation.py"] --> CSV[("donnees_simulation.csv")] --> TR["training.py"]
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
`scripts/generate_report.sh` (graphiques gnuplot et rapport LaTeX) et `scripts/scriptClassement.sh`.

**Joueur robot** (`src/joueur_robot.c`, `src/interface.c`). Deux threads : l'un reçoit les messages du
serveur et met à jour la fenêtre SDL2 (ses cartes face visible, celles de l'autre joueur face cachée, la
dernière carte posée au centre) ; l'autre choisit sa plus petite carte, appelle
`decision.predict(derniere_carte, plus_petite_carte, nombre_joueurs)` par l'API C de Python, dort le
temps prédit, puis joue.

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
sudo apt install build-essential pkg-config libsdl2-dev libsdl2-ttf-dev python3-dev fonts-dejavu-core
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

Pour régénérer les données et réentraîner le modèle : `make donnees`, puis `make modele`.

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
- `tests/test_decision.py` : les features arrivent au modèle dans l'ordre des colonnes d'entraînement, le
  modèle est trouvé quel que soit le dossier courant, et le modèle fourni renvoie un délai fini.
- `tests/test_simulation.py` : cohérence des données d'entraînement générées.
- `tests/test_partie.py` : parties complètes contre le vrai `bin/serveur` avec des clients qui parlent le
  protocole. Une partie jouée dans l'ordre est gagnée en 5 manches, avec des temps de réaction en secondes
  réelles ; une carte posée trop tôt fait perdre ; le client console `joueur_humain` joue deux parties de
  bout en bout. Le serveur espace ses envois d'une seconde : ces tests durent un peu plus de 2 minutes.
  Une partie contre le vrai `joueur_robot` s'y ajoute si `make` l'a compilé et qu'un écran est disponible
  (sinon elle est ignorée) : le robot doit poser toute sa main, de la plus petite carte à la plus grande.

La CI GitHub Actions lance ruff et ces tests, puis compile le robot et joue la partie contre lui sous Xvfb.

## Le modèle du robot : ce qu'il apprend, et ses limites

Le modèle est un `XGBRegressor` (100 arbres, profondeur 6). Ses entrées : la plus petite carte du robot, la
dernière carte posée et le nombre de joueurs ; sa sortie : un temps d'attente en secondes. Il est entraîné
sur `donnees_simulation.csv`, produit par `scripts/simulation.py` (10 000 parties simulées, cartes de 1 à
100, 2 à 5 joueurs).

Le temps d'attente de ces données simulées est tiré uniformément entre 1 et 15 secondes, indépendamment de
la situation. Le modèle ne peut donc apprendre qu'un délai moyen, voisin de 8 secondes, et non le « bon
moment » de jouer. Le robot respecte bien l'ordre de ses propres cartes, mais il ne règle pas son rythme
sur l'écart entre sa carte et la dernière carte posée, ce que font les joueurs humains. Pour qu'il apprenne
réellement, il faudrait l'entraîner sur des délais qui dépendent de cet écart : des parties humaines
enregistrées, ou une stratégie de référence simulée.

## Structure du dépôt

```
mind/
├── Makefile               make, make console, make test, make donnees, make modele
├── include/               en-têtes ; reseau.h : port et hôte du jeu
├── src/
│   ├── serveur.c          serveur TCP multithread, statistiques
│   ├── joueur_humain.c    client console
│   ├── joueur_robot.c     client robot : Python embarqué, threads d'envoi et de réception
│   ├── interface.c        rendu SDL2 de la table
│   └── decision.py        prédiction du délai par le modèle
├── scripts/
│   ├── simulation.py      génère les données d'entraînement
│   ├── training.py        entraîne et sauvegarde modele_entrainement.joblib
│   ├── analyse.py         histogramme des délais simulés
│   ├── generate_report.sh graphiques gnuplot et rapport LaTeX de fin de session
│   └── scriptClassement.sh tri du classement
├── data/                  statistiques, classement et rapport de la dernière session
└── tests/                 tests C, tests Python et parties de bout en bout
```

## Technologies

C (gnu11) · sockets TCP · pthreads · SDL2 / SDL_ttf · API C de Python · Python · pandas · XGBoost ·
scikit-learn · gnuplot · LaTeX · pytest

## Licence

[MIT](LICENSE)
