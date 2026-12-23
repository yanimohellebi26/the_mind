# The Mind — compilation du serveur et des clients (Linux)
#
#   make             serveur + joueur humain + joueur robot (SDL2 + Python embarqué)
#   make console     serveur + joueur humain seulement (aucune dépendance externe)
#   make test        tests C (fonctions du serveur) puis tests Python (pytest)
#   make test-interface  dessine la fenêtre du robot sans écran et la vérifie
#   make clean       supprime bin/
#
# Dépendances du robot (Debian/Ubuntu) :
#   sudo apt install build-essential pkg-config libsdl2-dev libsdl2-ttf-dev \
#                    python3-dev
#
# Si le module pkg-config de Python ne s'appelle pas python3-embed sur votre
# système, précisez-le : make PYTHON_PC=python-3.12-embed
#
# CFLAGS peut être remplacé sans perdre les avertissements :
#   make CFLAGS="-O2 -Werror"

CC         ?= gcc
CFLAGS     ?= -O2 -g
WARNINGS   := -Wall -Wextra -Wno-unused-parameter
ALL_CFLAGS  = -std=gnu11 $(WARNINGS) -Iinclude $(CFLAGS)
LDLIBS     += -pthread
PKG_CONFIG ?= pkg-config
PYTHON_PC  ?= python3-embed
PYTHON     ?= python3

SRC_DIR := src
INC_DIR := include
BIN_DIR := bin

# Évaluées uniquement lors de la compilation du robot (=, pas :=) :
# « make console » fonctionne donc sans SDL2 ni en-têtes Python.
ROBOT_CFLAGS = $(shell $(PKG_CONFIG) --cflags $(PYTHON_PC) sdl2 SDL2_ttf)
ROBOT_LDLIBS = $(shell $(PKG_CONFIG) --libs $(PYTHON_PC) sdl2 SDL2_ttf) -lm

SERVEUR      := $(BIN_DIR)/serveur
HUMAIN       := $(BIN_DIR)/joueur_humain
ROBOT        := $(BIN_DIR)/joueur_robot
TEST_SERVEUR := $(BIN_DIR)/test_serveur
TEST_INTERFACE := $(BIN_DIR)/test_interface
APERCUS      ?= $(BIN_DIR)

.PHONY: all console test test-c test-py test-interface clean donnees modele evaluer table

all: $(SERVEUR) $(HUMAIN) $(ROBOT)

console: $(SERVEUR) $(HUMAIN)

$(BIN_DIR):
	mkdir -p $@

$(SERVEUR): $(SRC_DIR)/serveur.c $(INC_DIR)/serveur.h $(INC_DIR)/reseau.h | $(BIN_DIR)
	$(CC) $(ALL_CFLAGS) -o $@ $(filter %.c,$^) $(LDLIBS)

$(HUMAIN): $(SRC_DIR)/joueur_humain.c $(INC_DIR)/joueur_humain.h $(INC_DIR)/reseau.h | $(BIN_DIR)
	$(CC) $(ALL_CFLAGS) -o $@ $(filter %.c,$^) $(LDLIBS)

$(ROBOT): $(SRC_DIR)/joueur_robot.c $(SRC_DIR)/interface.c $(INC_DIR)/joueur_robot.h $(INC_DIR)/interface.h $(INC_DIR)/reseau.h | $(BIN_DIR)
	$(CC) $(ALL_CFLAGS) $(ROBOT_CFLAGS) -o $@ $(filter %.c,$^) $(ROBOT_LDLIBS) $(LDLIBS)

# --- Tests -----------------------------------------------------------------
# test_serveur.c inclut serveur.c (main renommé) : pas de .c à lier en plus.
$(TEST_SERVEUR): tests/test_serveur.c $(SRC_DIR)/serveur.c $(INC_DIR)/serveur.h $(INC_DIR)/reseau.h | $(BIN_DIR)
	$(CC) $(ALL_CFLAGS) -o $@ tests/test_serveur.c $(LDLIBS)

test: test-c test-py

test-c: $(TEST_SERVEUR)
	./$(TEST_SERVEUR)

# Demande SDL2, comme le robot ; les images vont dans $(APERCUS).
$(TEST_INTERFACE): tests/test_interface.c $(SRC_DIR)/interface.c $(INC_DIR)/interface.h | $(BIN_DIR)
	$(CC) $(ALL_CFLAGS) $(ROBOT_CFLAGS) -o $@ tests/test_interface.c $(ROBOT_LDLIBS) $(LDLIBS)

test-interface: $(TEST_INTERFACE)
	mkdir -p $(APERCUS)
	./$(TEST_INTERFACE) $(APERCUS)

# Les tests de bout en bout lancent bin/serveur et bin/joueur_humain.
test-py: console
	$(PYTHON) -m pytest tests

# --- Données et modèle du robot (Python) ---------------------------------
donnees:
	cd scripts && $(PYTHON) simulation.py

modele:
	cd scripts && $(PYTHON) training.py

# Taux de victoire de l'ancien modèle, des règles et du nouveau modèle.
evaluer:
	cd scripts && $(PYTHON) evaluer.py

# Décisions du modèle en JSON, lues par la version Web.
table:
	cd scripts && $(PYTHON) exporter_table.py

clean:
	rm -rf $(BIN_DIR)
