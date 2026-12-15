"""Tests du générateur de données d'entraînement (scripts/simulation.py)."""
import random

import simulation


def test_donnees_simulees_coherentes():
    random.seed(0)
    n_parties = 200

    df = simulation.simuler(n_parties)

    assert list(df.columns) == ['carte_la_plus_petite', 'derniere_carte', 'nombre_joueurs', 'temps_attente']
    # Le robot joue ses 10 cartes, une par tour, en partant de « aucune carte posée » (-1).
    assert len(df) == 10 * n_parties
    assert (df['derniere_carte'] == -1).sum() == n_parties
    # Il joue toujours une carte plus grande que la précédente.
    assert (df['carte_la_plus_petite'] > df['derniere_carte']).all()
    assert df['carte_la_plus_petite'].between(1, simulation.MAX_CARTES).all()
    assert df['nombre_joueurs'].between(2, 5).all()
    assert df['temps_attente'].between(1, 15).all()
