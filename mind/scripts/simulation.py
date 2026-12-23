"""Parties simulées de The Mind, avec une horloge, pour entraîner et évaluer le robot.

Le partenaire est simulé, ce n'est pas un humain enregistré. Il attend
« rythme × écart » secondes, l'écart étant sa plus petite carte moins la dernière
posée, avec un bruit multiplicatif : on estime une durée avec une erreur
proportionnelle à cette durée. Son rythme ne change pas pendant la partie et le
robot ne le connaît pas.

À chaque carte posée, les deux joueurs repartent de zéro : c'est ce que fait
joueur_robot.c, qui recommence son attente quand l'autre joueur pose une carte.

    python simulation.py          (ou « make donnees » depuis mind/)
"""
import math
import random
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'src'))
import decision

MAX_CARTES = 50
MAX_MANCHES = 5
BRUIT = 0.15
# Rythmes possibles du partenaire, en secondes par point d'écart. L'intervalle est
# centré (en échelle log) sur 1 s, le rythme de la règle fixe « délai = écart ».
RYTHME_LENT = 3.0
RYTHME_RAPIDE = 1 / 3
N_PARTIES = 20000
COLONNES = [*decision.COLONNES, 'rythme_partenaire']


def tirer_rythme(rng):
    """Rythme inconnu : log-uniforme entre 1/3 et 3 secondes par point."""
    return math.exp(rng.uniform(math.log(RYTHME_RAPIDE), math.log(RYTHME_LENT)))


def regle_ecart(ecart, derniere, somme_delais, somme_ecarts, n):
    """Règle fixe : une seconde par point d'écart."""
    return float(ecart)


def regle_adaptative(ecart, derniere, somme_delais, somme_ecarts, n):
    """Sans apprentissage : l'écart multiplié par le rythme moyen observé (1 s au départ)."""
    return ecart * (somme_delais / somme_ecarts if n else 1.0)


def jouer_partie(rng, strategie, rythme, bruit=BRUIT, situations=None):
    """Joue une partie et renvoie le nombre de manches réussies (5 = partie gagnée).

    strategie(ecart, derniere, somme_delais, somme_ecarts, n) -> délai du robot (s).
    Si situations est une liste, chaque décision du robot y est ajoutée.
    """
    somme_delais, somme_ecarts, n = 0.0, 0, 0
    for manche in range(1, MAX_MANCHES + 1):
        cartes = rng.sample(range(1, MAX_CARTES + 1), 2 * manche)
        robot, partenaire = sorted(cartes[:manche]), sorted(cartes[manche:])
        derniere = 0
        # Dès qu'une main est vide, l'autre joueur pose le reste dans l'ordre.
        while robot and partenaire:
            ecart = robot[0] - derniere
            if situations is not None:
                situations.append((*decision.situation(ecart, somme_delais, somme_ecarts, n), rythme))
            attente_robot = strategie(ecart, derniere, somme_delais, somme_ecarts, n)
            ecart_partenaire = partenaire[0] - derniere
            attente = rythme * ecart_partenaire * math.exp(rng.gauss(0, bruit))
            if attente < attente_robot:
                if partenaire[0] > robot[0]:
                    return manche - 1
                derniere = partenaire.pop(0)
                somme_delais += attente
                somme_ecarts += ecart_partenaire
                n += 1
            else:
                if robot[0] > partenaire[0]:
                    return manche - 1
                derniere = robot.pop(0)
    return MAX_MANCHES


def simuler(n_parties=N_PARTIES, strategie=regle_adaptative, graine=0):
    """Décisions rencontrées par le robot, avec le rythme réel du partenaire (la cible)."""
    rng = random.Random(graine)
    situations = []
    for _ in range(n_parties):
        jouer_partie(rng, strategie, tirer_rythme(rng), situations=situations)
    return pd.DataFrame(situations, columns=COLONNES)


if __name__ == '__main__':
    donnees = simuler()
    donnees.to_csv(Path(__file__).with_name('donnees_simulation.csv'), index=False)
    print(f"{len(donnees)} décisions enregistrées dans donnees_simulation.csv")
