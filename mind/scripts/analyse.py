"""Vérifie d'un coup d'œil les données simulées : attente visée selon l'écart.

Lancer « make donnees » d'abord ; la figure s'ouvre dans une fenêtre.
"""
from pathlib import Path

import matplotlib.pyplot as plt
import pandas as pd

donnees = pd.read_csv(Path(__file__).with_name('donnees_simulation.csv'))
donnees['attente'] = donnees['ecart'] * donnees['rythme_partenaire']
print(donnees.describe())

echantillon = donnees.sample(min(len(donnees), 5000), random_state=0)
plt.scatter(echantillon['ecart'], echantillon['attente'], s=4, alpha=0.3)
plt.xlabel("Écart entre la carte du robot et la dernière posée")
plt.ylabel("Attente visée (s)")
plt.title("Données d'entraînement : l'attente suit l'écart et le rythme du partenaire")
plt.show()
