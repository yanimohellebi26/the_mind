"""Tests du simulateur (scripts/simulation.py) et de l'évaluation du robot."""
import json
import random
from pathlib import Path

import evaluer
import exporter_table
import pytest
import simulation


def test_donnees_simulees_coherentes():
    df = simulation.simuler(200, graine=0)

    assert list(df.columns) == simulation.COLONNES
    assert len(df) >= 200  # au moins une décision par partie
    assert df['ecart'].between(1, simulation.MAX_CARTES).all()
    assert df['rythme_partenaire'].between(simulation.RYTHME_RAPIDE, simulation.RYTHME_LENT).all()
    # Le rythme n'est inconnu (-1) que tant que rien n'a été observé.
    assert ((df['rythme_observe'] == -1) == (df['observations'] == 0)).all()


def test_deux_joueurs_parfaits_gagnent_toujours():
    # Même rythme et aucun bruit : la plus petite carte sort toujours la première.
    rng = random.Random(0)
    resultats = {simulation.jouer_partie(rng, simulation.regle_ecart, 1.0, bruit=0) for _ in range(300)}
    assert resultats == {simulation.MAX_MANCHES}


def test_intervalle_de_confiance():
    bas, haut = evaluer.wilson(50, 100)
    assert (bas, haut) == pytest.approx((0.404, 0.596), abs=0.001)
    assert evaluer.wilson(0, 100)[0] == pytest.approx(0)


def test_nouveau_modele_au_moins_aussi_bon_que_la_regle_fixe():
    pytest.importorskip('xgboost')
    parties = 2000
    modele = exporter_table.strategie_table(exporter_table.calculer_table())
    gagnees_modele, _ = evaluer.mesurer(modele, None, parties)
    gagnees_regle, _ = evaluer.mesurer(simulation.regle_ecart, None, parties)
    assert evaluer.wilson(gagnees_modele, parties)[0] > evaluer.wilson(gagnees_regle, parties)[1]


def test_table_de_la_version_web_a_jour():
    pytest.importorskip('xgboost')
    fichier = Path(__file__).resolve().parents[2] / 'web' / 'src' / 'robot-table.json'
    for ligne_web, ligne in zip(json.loads(fichier.read_text())['rythmes'], exporter_table.calculer_table(), strict=True):
        for rythmes_web, rythmes in zip(ligne_web, ligne, strict=True):
            assert rythmes_web == pytest.approx(rythmes, abs=2e-4)
