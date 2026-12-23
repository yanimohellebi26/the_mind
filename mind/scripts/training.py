"""Entraîne le modèle du robot (modele_entrainement.joblib).

Cible : le logarithme du rythme réel du partenaire, connu du simulateur mais pas du
robot. Deux passes : la première sur les parties d'une règle adaptative, la seconde
sur celles du modèle issu de la première, pour apprendre sur les situations que le
robot rencontre vraiment.

    python training.py          (ou « make modele » depuis mind/)
"""
import time
from pathlib import Path

import exporter_table
import joblib
import numpy as np
import simulation
import xgboost as xgb
from simulation import decision
from sklearn.metrics import mean_absolute_error
from sklearn.model_selection import train_test_split

GRAINE = 42


def entrainer(donnees):
    """Entraîne un modèle ; renvoie aussi son erreur moyenne sur 20 % de décisions à part."""
    x = donnees[decision.COLONNES].to_numpy(dtype=np.float32)
    y = np.log(donnees['rythme_partenaire'].to_numpy())
    x_train, x_test, y_train, y_test = train_test_split(x, y, test_size=0.2, random_state=GRAINE)
    modele = xgb.XGBRegressor(
        n_estimators=150, max_depth=4, learning_rate=0.1, min_child_weight=50,
        n_jobs=4, random_state=GRAINE,
    )
    modele.fit(x_train, y_train)
    return modele, mean_absolute_error(y_test, modele.predict(x_test))


if __name__ == '__main__':
    debut = time.monotonic()
    donnees = simulation.simuler(graine=GRAINE)
    modele, _ = entrainer(donnees)
    strategie = exporter_table.strategie_table(exporter_table.calculer_table(modele))
    donnees = simulation.simuler(strategie=strategie, graine=GRAINE + 1)
    modele, erreur = entrainer(donnees)
    joblib.dump(modele, Path(__file__).with_name('modele_entrainement.joblib'), compress=3)
    print(f"{len(donnees)} décisions, erreur absolue moyenne sur log(rythme) : {erreur:.3f}")
    print(f"Modèle enregistré en {time.monotonic() - debut:.0f} s.")
