"""Table complète des décisions du modèle : rythme prédit pour chaque situation.

table[observations][case du rythme observé][écart - 1] ; sans observation, la case
du rythme n'existe pas et table[0] n'a qu'une ligne. La version Web lit ce fichier.

    python exporter_table.py          (ou « make table » depuis mind/)
"""
import json
import random
from pathlib import Path

from simulation import decision


def calculer_table(modele=None):
    """Liste imbriquée des rythmes prédits, arrondis à 5 décimales."""
    ecarts = range(1, decision.MAX_ECART + 1)
    cles = [(0, -1)] + [(n, r) for n in range(1, decision.MAX_OBSERVATIONS + 1)
                        for r in range(decision.N_RYTHMES)]
    situations = [(e, r, n) for n, r in cles for e in ecarts]
    valeurs = [round(float(v), 5) for v in decision.rythmes_predits(situations, modele)]
    table = [[] for _ in range(decision.MAX_OBSERVATIONS + 1)]
    for i, (n, _) in enumerate(cles):
        table[n].append(valeurs[i * decision.MAX_ECART:(i + 1) * decision.MAX_ECART])
    return table


def strategie_table(table):
    """Stratégie pour simulation.jouer_partie, sans rappeler le modèle à chaque carte."""
    def attendre(ecart, derniere, somme_delais, somme_ecarts, n):
        e, r, n = decision.situation(ecart, somme_delais, somme_ecarts, n)
        return e * table[n][max(r, 0)][e - 1]
    return attendre


def exemples(nombre=300, graine=7):
    """Délais de decision.predict sur des situations tirées au hasard, pour le test de la version Web."""
    rng = random.Random(graine)
    cas = []
    for _ in range(nombre):
        derniere = rng.randint(0, 48)
        entrees = [derniere, rng.randint(derniere + 1, 50), 0.0, 0, 0]
        n = rng.randint(0, 9)
        if n:
            ecarts = rng.randint(n, 25 * n)
            entrees[2:] = [round(ecarts * rng.uniform(0.05, 9), 3), ecarts, n]
        cas.append([*entrees, round(decision.predict(*entrees), 4)])
    return cas


if __name__ == '__main__':
    web = Path(__file__).resolve().parents[2] / 'web'
    sortie = web / 'src' / 'robot-table.json'
    (web / 'tests' / 'delais-python.json').write_text(json.dumps(exemples()) + '\n')
    sortie.write_text(json.dumps({
        'rythmeMin': decision.RYTHME_MIN,
        'pasParOctave': decision.PAS_PAR_OCTAVE,
        'rythmes': calculer_table(),
    }, separators=(',', ':')) + '\n')
    print(f"Table écrite dans {sortie} ({sortie.stat().st_size // 1024} Ko)")
