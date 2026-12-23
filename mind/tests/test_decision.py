"""Tests du module de décision du robot (src/decision.py)."""
import math
import os

import numpy as np
import pytest

import decision


class FauxModele:
    """Prédit toujours un rythme de 2 s par point et garde les entrées reçues."""

    def predict(self, situations):
        self.situations = situations
        return np.full(len(situations), math.log(2))


@pytest.fixture
def faux_modele(monkeypatch):
    faux = FauxModele()
    monkeypatch.setattr(decision, '_modele', faux)
    return faux


def test_delai_proportionnel_a_l_ecart(faux_modele):
    assert decision.predict(12, 30) == pytest.approx(2 * 18, rel=1e-5)
    assert faux_modele.situations.tolist() == [[18, -1, 0]]


def test_debut_de_manche(faux_modele):
    # 0 et -1 veulent dire « aucune carte posée » : l'écart est la valeur de la carte.
    assert decision.predict(0, 9) == decision.predict(-1, 9) == pytest.approx(18, rel=1e-5)


def test_rythme_observe_transmis_au_modele(faux_modele):
    # 20 s d'attente pour 20 points d'écart : 1 s par point, soit 3 octaves au-dessus de 0,125.
    decision.predict(10, 15, somme_delais=20.0, somme_ecarts=20, n=2)
    assert faux_modele.situations.tolist() == [[5, 3 * decision.PAS_PAR_OCTAVE, 2]]


def test_situations_bornees():
    assert decision.situation(-4, 0.0, 0, 0) == (1, -1, 0)
    assert decision.situation(3, 0.0, 5, 50) == (3, 0, decision.MAX_OBSERVATIONS)
    assert decision.situation(3, 1e6, 1, 1) == (3, decision.N_RYTHMES - 1, 1)


@pytest.mark.skipif('THE_MIND_MODELE' in os.environ, reason='modèle remplacé par THE_MIND_MODELE')
def test_modele_trouve_quel_que_soit_le_dossier_courant(tmp_path, monkeypatch):
    # L'ancien chemin '../scripts/...' dépendait du dossier d'où le robot était lancé.
    monkeypatch.chdir(tmp_path)
    assert decision.CHEMIN_MODELE.is_absolute()
    assert decision.CHEMIN_MODELE.is_file()


def test_modele_fourni_attend_selon_l_ecart_et_le_rythme(monkeypatch):
    pytest.importorskip('xgboost')
    monkeypatch.setattr(decision, '_modele', None)

    # Plus l'écart est grand, plus le robot attend (l'ancien modèle : 8 s dans tous les cas).
    assert decision.predict(20, 22) < 4
    assert 15 < decision.predict(20, 45) < 60
    # Il ralentit avec un partenaire lent et accélère avec un partenaire rapide.
    rapide = decision.predict(20, 30, somme_delais=20.0, somme_ecarts=40, n=3)
    lent = decision.predict(20, 30, somme_delais=80.0, somme_ecarts=40, n=3)
    assert 3 < rapide < 7
    assert 14 < lent < 26
