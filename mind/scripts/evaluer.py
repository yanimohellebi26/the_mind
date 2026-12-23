"""Taux de victoire du robot face à des partenaires simulés, avec IC à 95 % (Wilson).

Les parties sont tirées avec les mêmes graines pour chaque stratégie.
L'ancien modèle (entraîné sur des délais tirés au hasard entre 1 et 15 s) est rejoué
depuis ses prédictions, ancien_modele.json : table[dernière carte][carte - dernière - 1].

    python evaluer.py [parties]          (ou « make evaluer » depuis mind/)
"""
import json
import math
import random
import sys
from pathlib import Path

import exporter_table
import simulation

GRAINE = 2026
PARTIES = 20000
PARTENAIRES = {
    'rapide (0,5 s par point)': 0.5,
    'moyen (1 s par point)': 1.0,
    'lent (2 s par point)': 2.0,
    'inconnu (1/3 à 3 s par point)': None,
}


def wilson(reussites, total, z=1.96):
    """Intervalle de confiance à 95 % d'une proportion."""
    p = reussites / total
    centre = (p + z * z / (2 * total)) / (1 + z * z / total)
    demi = z * math.sqrt(p * (1 - p) / total + z * z / (4 * total * total)) / (1 + z * z / total)
    return centre - demi, centre + demi


def mesurer(strategie, rythme, parties, bruit=simulation.BRUIT):
    """Renvoie (parties gagnées, manches réussies en moyenne) ; rythme None = inconnu."""
    graines = random.Random(GRAINE)
    gagnees = manches = 0
    for _ in range(parties):
        # Une graine par partie : une partie plus courte ne décale pas les suivantes.
        rng = random.Random(graines.getrandbits(64))
        tire = simulation.tirer_rythme(rng)
        n = simulation.jouer_partie(rng, strategie, rythme or tire, bruit)
        manches += n
        gagnees += n == simulation.MAX_MANCHES
    return gagnees, manches / parties


def ancien_modele():
    delais = json.loads(Path(__file__).with_name('ancien_modele.json').read_text())
    return lambda ecart, derniere, *_: delais[derniere][ecart - 1]


def strategies():
    return {
        'Ancien modèle': ancien_modele(),
        'Règle « délai = écart »': simulation.regle_ecart,
        'Règle adaptative (moyenne)': simulation.regle_adaptative,
        'Nouveau modèle': exporter_table.strategie_table(exporter_table.calculer_table()),
    }


if __name__ == '__main__':
    parties = int(sys.argv[1]) if len(sys.argv) > 1 else PARTIES
    print(f"{parties} parties par mesure, graine {GRAINE}, partenaires simulés")
    for bruit in (simulation.BRUIT, 2 * simulation.BRUIT):
        for nom, rythme in PARTENAIRES.items():
            print(f"\nPartenaire {nom}, bruit {bruit:.0%}")
            for titre, strategie in strategies().items():
                gagnees, manches = mesurer(strategie, rythme, parties, bruit)
                bas, haut = wilson(gagnees, parties)
                print(f"  {titre:28} {gagnees / parties:7.2%}  [{bas:.2%} ; {haut:.2%}]"
                      f"  {manches:.2f} manches")
