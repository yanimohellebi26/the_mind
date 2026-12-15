"""Tests de bout en bout : vraies parties contre bin/serveur.

Les clients de test parlent le protocole TCP du jeu :
  - à la connexion : le nom, puis (une seconde plus tard) le nombre de parties ;
  - le serveur envoie des messages texte (DEBUT, SIGNAL, GAGNE, PERDU, FIN, FINS) ;
  - après SIGNAL : un int (numéro de manche = nombre de cartes) puis les cartes,
    en int natifs de 4 octets ;
  - une carte posée par un autre joueur arrive en texte, suivie de son nom.
Le serveur sépare ses envois par des sleep(1) : ces tests durent environ 2 minutes.
"""
import os
import queue
import re
import socket
import struct
import subprocess
import threading
import time
from pathlib import Path
from types import SimpleNamespace

import pytest

RACINE = Path(__file__).resolve().parent.parent
SERVEUR = RACINE / 'bin' / 'serveur'
HUMAIN = RACINE / 'bin' / 'joueur_humain'
MOTS_CLES = {'DEBUT', 'GAGNE', 'PERDU', 'FIN', 'FINS'}
MAX_MANCHES = 5
# Le serveur met environ 1 s à traiter une carte (il dort pendant la diffusion) :
# au-delà, deux cartes d'un même joueur ne risquent pas d'arriver collées.
PAUSE_ENTRE_CARTES = 1.5
# Après la dernière carte distribuée, le serveur dort encore 1 s avant de lire
# les cartes posées. Une carte posée pendant ce temps est traitée en retard, et
# la suivante du même joueur part collée au nom (« Alice13 ») : on attend donc.
PAUSE_APRES_DISTRIBUTION = 1.5
DELAI = 60


def port_libre():
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        return s.getsockname()[1]


def lire_lignes(flux, lignes, nouvelle_ligne):
    for ligne in flux:
        with nouvelle_ligne:
            lignes.append(ligne.rstrip('\n'))
            nouvelle_ligne.notify_all()


class SortieSurveillee:
    """Lit la sortie d'un processus dans un thread et permet d'y attendre un motif."""

    def __init__(self, flux):
        self.lignes = []
        self._cond = threading.Condition()
        threading.Thread(target=lire_lignes, args=(flux, self.lignes, self._cond), daemon=True).start()
        self._lu = 0

    def attendre(self, motif, delai=DELAI):
        """Attend la prochaine ligne (après la dernière trouvée) qui contient le motif."""
        expr = re.compile(motif)
        fin = time.monotonic() + delai
        with self._cond:
            while True:
                for i in range(self._lu, len(self.lignes)):
                    trouve = expr.search(self.lignes[i])
                    if trouve:
                        self._lu = i + 1
                        return trouve
                reste = fin - time.monotonic()
                if reste <= 0:
                    raise AssertionError(f'motif {motif!r} absent de :\n' + '\n'.join(self.lignes))
                self._cond.wait(reste)


@pytest.fixture
def serveur(tmp_path):
    if not SERVEUR.exists():
        pytest.skip("bin/serveur absent : lancer d'abord « make console »")
    # Le serveur écrit dans ../data et appelle ../scripts/*.sh depuis son dossier
    # courant : on lui donne une arborescence jetable pour ne pas toucher au dépôt.
    (tmp_path / 'bin').mkdir()
    (tmp_path / 'data').mkdir()
    env = {**os.environ, 'THE_MIND_PORT': str(port_libre())}
    proc = subprocess.Popen(
        [str(SERVEUR)], cwd=tmp_path / 'bin', env=env,
        stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
    )
    sortie = SortieSurveillee(proc.stdout)
    sortie.attendre('en attente de connexions')

    def terminer():
        assert proc.wait(timeout=30) == 0, '\n'.join(sortie.lignes)
        return sortie.lignes

    yield SimpleNamespace(port=int(env['THE_MIND_PORT']), env=env, sortie=sortie,
                          data=tmp_path / 'data', terminer=terminer)
    if proc.poll() is None:
        proc.kill()
    proc.wait()


class ClientTest:
    """Joueur piloté par le test, qui parle directement le protocole TCP."""

    def __init__(self, serveur, nom, parties):
        self.nom = nom
        self.vus = []  # (nom, carte) posées par les autres joueurs
        self._evenements = queue.Queue()
        self.sock = socket.create_connection(('127.0.0.1', serveur.port), timeout=DELAI)
        self.sock.sendall(nom.encode())
        time.sleep(1)  # le serveur lit le nom puis le nombre de parties en deux recv()
        self.sock.sendall(str(parties).encode())
        serveur.sortie.attendre('Nouveau joueur connecté')
        threading.Thread(target=self._lire, daemon=True).start()

    def _recevoir(self, n):
        donnees = b''
        while len(donnees) < n:
            morceau = self.sock.recv(n - len(donnees))
            if not morceau:
                raise ConnectionError('connexion fermée')
            donnees += morceau
        return donnees

    def _entier(self):
        return struct.unpack('=i', self._recevoir(4))[0]

    def _lire(self):
        try:
            while True:
                donnees = self.sock.recv(256)
                if not donnees:
                    break
                message = donnees.decode()
                if message == 'SIGNAL':
                    manche = self._entier()
                    self._evenements.put(('MAIN', manche, [self._entier() for _ in range(manche)]))
                elif message in MOTS_CLES:
                    self._evenements.put((message,))
                else:
                    nom = self.sock.recv(250).decode()
                    self._evenements.put(('JOUE', nom, int(message)))
        except (OSError, ValueError) as erreur:
            self._evenements.put(('ERREUR', repr(erreur)))
        self._evenements.put(('FERME',))

    def suivant(self):
        """Prochain événement de jeu ; DEBUT est ignoré, les cartes des autres sont notées."""
        while True:
            evenement = self._evenements.get(timeout=DELAI)
            if evenement[0] == 'JOUE':
                self.vus.append(evenement[1:])
            elif evenement[0] != 'DEBUT':
                return evenement

    def jouer(self, carte):
        self.sock.sendall(str(carte).encode())
        time.sleep(PAUSE_ENTRE_CARTES)

    def fermer(self):
        self.sock.close()


def lire_stats(data):
    lignes = (data / 'stats.txt').read_text().splitlines()
    parties = [ligne.split() for ligne in lignes if ligne[:1].isdigit()]
    total = next(ligne.split('\t') for ligne in lignes if ligne.startswith('Total'))
    return parties, total


def temps_de_reaction_moyen(data):
    lignes = (data / 'stats.txt').read_text().splitlines()
    return float(next(ligne.split('\t')[3] for ligne in lignes if ligne.startswith('Temps')))


def test_partie_gagnee_quand_les_cartes_sont_posees_dans_l_ordre(serveur):
    alice = ClientTest(serveur, 'Alice', parties=1)
    bob = ClientTest(serveur, 'Bob', parties=1)
    cartes_alice = []

    for manche in range(1, MAX_MANCHES + 1):
        main_alice, main_bob = alice.suivant(), bob.suivant()
        assert main_alice[:2] == ('MAIN', manche)
        assert main_bob[:2] == ('MAIN', manche)
        cartes_alice += main_alice[2]
        time.sleep(PAUSE_APRES_DISTRIBUTION)
        # Les deux joueurs coopèrent parfaitement : toutes les cartes dans l'ordre croissant.
        ordre = sorted([(c, alice) for c in main_alice[2]] + [(c, bob) for c in main_bob[2]],
                       key=lambda paire: paire[0])
        for carte, joueur in ordre:
            joueur.jouer(carte)

    for joueur in (alice, bob):
        assert joueur.suivant() == ('GAGNE',)
        assert joueur.suivant() == ('FIN',)
        assert joueur.suivant() == ('FINS',)
    serveur.terminer()

    parties, total = lire_stats(serveur.data)
    assert [p[:3] for p in parties] == [['1', str(MAX_MANCHES), '0']]
    assert total[:3] == ['Total', str(MAX_MANCHES), '0']
    assert (serveur.data / 'classement.txt').read_text() == f'2,{MAX_MANCHES}\n'
    # Temps de réaction en secondes réelles : les 30 cartes ont été posées à
    # PAUSE_ENTRE_CARTES d'intervalle (avec clock(), temps processeur, on lisait ~0).
    assert float(parties[0][3]) > 10
    assert 0.5 < temps_de_reaction_moyen(serveur.data) < DELAI
    # Chaque carte d'Alice a été diffusée à Bob, avec le nom d'Alice.
    assert sorted(carte for nom, carte in bob.vus if nom == 'Alice') == sorted(cartes_alice)


def test_manche_perdue_si_une_carte_est_posee_trop_tot(serveur):
    alice = ClientTest(serveur, 'Alice', parties=1)
    bob = ClientTest(serveur, 'Bob', parties=1)

    (_, _, [carte_alice]), (_, _, [carte_bob]) = alice.suivant(), bob.suivant()
    # La plus grande carte est posée en premier : la manche est perdue.
    (grande, premier), (petite, second) = sorted(
        [(carte_alice, alice), (carte_bob, bob)], key=lambda paire: paire[0], reverse=True)
    premier.jouer(grande)
    second.jouer(petite)

    for joueur in (alice, bob):
        assert joueur.suivant() == ('PERDU',)
        assert joueur.suivant() == ('FIN',)
        assert joueur.suivant() == ('FINS',)
    serveur.terminer()

    parties, total = lire_stats(serveur.data)
    assert [p[:3] for p in parties] == [['1', '0', str(grande)]]
    assert total[:3] == ['Total', '0', '1']
    assert (serveur.data / 'classement.txt').read_text() == '2,0\n'


def test_joueur_humain_en_console(serveur):
    if not HUMAIN.exists():
        pytest.skip("bin/joueur_humain absent : lancer d'abord « make console »")
    humain = subprocess.Popen(
        [str(HUMAIN)], env=serveur.env, text=True,
        stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
    )
    try:
        ecran = SortieSurveillee(humain.stdout)
        humain.stdin.write('Alice\n2\n')
        humain.stdin.flush()
        serveur.sortie.attendre('Nouveau joueur connecté')
        bob = ClientTest(serveur, 'Bob', parties=2)

        # joueur_humain demande toujours 2 parties ; chacune est perdue à la première manche.
        for _ in range(2):
            ecran.attendre('DEBUT DE PARTIE')
            carte_humain = int(ecran.attendre(r'carte1 : (\d+)').group(1))
            _, manche, [carte_bob] = bob.suivant()
            assert manche == 1

            if carte_humain > carte_bob:
                humain.stdin.write(f'{carte_humain}\n')
                humain.stdin.flush()
                time.sleep(PAUSE_ENTRE_CARTES)
                bob.jouer(carte_bob)
            else:
                bob.jouer(carte_bob)
                humain.stdin.write(f'{carte_humain}\n')
                humain.stdin.flush()

            assert bob.suivant() == ('PERDU',)
            assert bob.suivant() == ('FIN',)
            ecran.attendre(rf'Bob a joué: {carte_bob}\b')
            ecran.attendre('Manche Perdue')
            ecran.attendre('FIN DE PARTIE')
            assert ('Alice', carte_humain) in bob.vus

        assert bob.suivant() == ('FINS',)
        ecran.attendre("C'est fini")
        assert humain.wait(timeout=30) == 0
        serveur.terminer()
    finally:
        if humain.poll() is None:
            humain.kill()
        humain.wait()

    parties, _ = lire_stats(serveur.data)
    assert [p[:2] for p in parties] == [['1', '0'], ['2', '0']]
