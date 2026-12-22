"""Tests du module de décision du robot (src/decision.py)."""
import math
import os

import pytest

import decision


def test_features_dans_l_ordre_des_colonnes_d_entrainement():
    # predict(derniere_carte, plus_petite_carte, num_players) : avant correction,
    # le C passait les deux cartes inversées au modèle.
    ligne = decision.construire_features(derniere_carte=12, plus_petite_carte=30, num_players=3)
    assert list(ligne.columns) == ['carte_la_plus_petite', 'derniere_carte', 'nombre_joueurs']
    assert ligne.iloc[0].tolist() == [30, 12, 3]


def test_predict_transmet_la_situation_au_modele(monkeypatch):
    class FauxModele:
        def predict(self, features):
            self.features = features
            return [4.5]

    faux = FauxModele()
    monkeypatch.setattr(decision, '_modele', faux)

    assert decision.predict(12, 30, 3) == 4.5
    assert faux.features.iloc[0].tolist() == [30, 12, 3]


@pytest.mark.skipif('THE_MIND_MODELE' in os.environ, reason='modèle remplacé par THE_MIND_MODELE')
def test_modele_trouve_quel_que_soit_le_dossier_courant(tmp_path, monkeypatch):
    # L'ancien chemin '../scripts/...' dépendait du dossier d'où le robot était lancé.
    monkeypatch.chdir(tmp_path)
    assert decision.CHEMIN_MODELE.is_absolute()
    assert decision.CHEMIN_MODELE.is_file()


def test_prediction_du_modele_fourni(monkeypatch):
    # Recharge le vrai modèle (XGBoost 2.1.3, cf. requirements.txt).
    pytest.importorskip('xgboost')
    monkeypatch.setattr(decision, '_modele', None)

    attente = decision.predict(derniere_carte=-1, plus_petite_carte=9, num_players=2)

    assert isinstance(attente, float)
    assert math.isfinite(attente)
    assert 0 < attente < 60
