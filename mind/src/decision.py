"""Décision du joueur robot : temps d'attente prédit avant de jouer sa plus petite carte.

Appelé depuis le C (joueur_robot.c) via l'interpréteur Python embarqué :
    predict(derniere_carte, plus_petite_carte, num_players) -> float (secondes)
"""
import os
from pathlib import Path

import joblib
import pandas as pd

COLONNES = ['carte_la_plus_petite', 'derniere_carte', 'nombre_joueurs']

# Modèle cherché à côté du projet, quel que soit le dossier courant du robot ;
# THE_MIND_MODELE permet d'en indiquer un autre.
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


def construire_features(derniere_carte, plus_petite_carte, num_players):
    """Ligne de features dans l'ordre des colonnes vues à l'entraînement."""
    return pd.DataFrame(
        [[plus_petite_carte, derniere_carte, num_players]], columns=COLONNES
    )


def predict(derniere_carte, plus_petite_carte, num_players):
    """Temps d'attente prédit, en secondes."""
    features = construire_features(derniere_carte, plus_petite_carte, num_players)
    return float(charger_modele().predict(features)[0])
