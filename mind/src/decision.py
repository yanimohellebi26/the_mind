"""Décision du joueur robot : temps d'attente avant de poser sa plus petite carte.

Le modèle (XGBoost) estime le rythme de l'autre joueur, en secondes par point
d'écart, d'après ses attentes déjà observées. Le délai est ce rythme multiplié par
l'écart entre la plus petite carte du robot et la dernière carte posée.

Appelé depuis le C (joueur_robot.c) via l'interpréteur Python embarqué :
    predict(derniere_carte, plus_petite_carte, somme_delais, somme_ecarts, n) -> secondes
"""
import math
import os
from pathlib import Path

import joblib
import numpy as np

COLONNES = ['ecart', 'rythme_observe', 'observations']

# Les entrées sont arrondies sur une grille : le modèle entier tient alors dans une
# table finie, que la version Web lit telle quelle (scripts/exporter_table.py).
MAX_ECART = 50
MAX_OBSERVATIONS = 6
RYTHME_MIN = 0.125
PAS_PAR_OCTAVE = 6
N_RYTHMES = 6 * PAS_PAR_OCTAVE + 1  # de 0,125 à 8 secondes par point

CHEMIN_MODELE = Path(os.environ.get(
    'THE_MIND_MODELE',
    Path(__file__).resolve().parent.parent / 'scripts' / 'modele_entrainement.joblib',
))

_modele = None


def charger_modele():
    """Charge le modèle une seule fois (au premier appel)."""
    global _modele
    if _modele is None:
        _modele = joblib.load(CHEMIN_MODELE)
    return _modele


def indice_rythme(somme_delais, somme_ecarts):
    """Case de la grille (échelle log) du rythme moyen observé."""
    rythme = max(somme_delais / somme_ecarts, RYTHME_MIN)
    indice = math.floor(math.log2(rythme / RYTHME_MIN) * PAS_PAR_OCTAVE + 0.5)
    return min(indice, N_RYTHMES - 1)


def situation(ecart, somme_delais, somme_ecarts, n):
    """Entrées du modèle : (écart, case du rythme observé, nombre d'observations)."""
    ecart = min(max(ecart, 1), MAX_ECART)
    if n <= 0 or somme_ecarts <= 0:
        return ecart, -1, 0
    return ecart, indice_rythme(somme_delais, somme_ecarts), min(n, MAX_OBSERVATIONS)


def rythmes_predits(situations, modele=None):
    """Rythme prédit (secondes par point) pour un tableau de situations."""
    modele = modele or charger_modele()
    return np.exp(modele.predict(np.asarray(situations, dtype=np.float32)))


def predict(derniere_carte, plus_petite_carte, somme_delais=0.0, somme_ecarts=0, n=0):
    """Temps d'attente, en secondes. derniere_carte vaut 0 ou -1 en début de manche."""
    entrees = situation(plus_petite_carte - max(derniere_carte, 0), somme_delais, somme_ecarts, n)
    return float(entrees[0] * rythmes_predits([entrees])[0])
