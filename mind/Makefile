# The Mind — compilation du serveur et des clients (Linux)
#
#   make             serveur + joueur humain + joueur robot (SDL2 + Python embarqué)
#   make console     serveur + joueur humain seulement (aucune dépendance externe)
#   make clean       supprime bin/
#
# Dépendances du robot (Debian/Ubuntu) :
#   sudo apt install build-essential pkg-config libsdl2-dev libsdl2-ttf-dev \
#                    python3-dev fonts-dejavu-core
#
# Si le module pkg-config de Python ne s'appelle pas python3-embed sur votre
# système, précisez-le : make PYTHON_PC=python-3.12-embed

CC         ?= gcc
CFLAGS     ?= -O2 -g
CFLAGS     += -std=gnu11 -Wall -Wextra -Wno-unused-parameter -Iinclude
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
ROBOT_LDLIBS = $(shell $(PKG_CONFIG) --libs $(PYTHON_PC) sdl2 SDL2_ttf)

SERVEUR := $(BIN_DIR)/serveur
HUMAIN  := $(BIN_DIR)/joueur_humain
ROBOT   := $(BIN_DIR)/joueur_robot

.PHONY: all console clean donnees modele

all: $(SERVEUR) $(HUMAIN) $(ROBOT)

console: $(SERVEUR) $(HUMAIN)

$(BIN_DIR):
	mkdir -p $@

$(SERVEUR): $(SRC_DIR)/serveur.c $(INC_DIR)/serveur.h | $(BIN_DIR)
	$(CC) $(CFLAGS) -o $@ $(filter %.c,$^) $(LDLIBS)

$(HUMAIN): $(SRC_DIR)/joueur_humain.c $(INC_DIR)/joueur_humain.h | $(BIN_DIR)
	$(CC) $(CFLAGS) -o $@ $(filter %.c,$^) $(LDLIBS)

$(ROBOT): $(SRC_DIR)/joueur_robot.c $(SRC_DIR)/interface.c $(INC_DIR)/joueur_robot.h $(INC_DIR)/interface.h | $(BIN_DIR)
	$(CC) $(CFLAGS) $(ROBOT_CFLAGS) -o $@ $(filter %.c,$^) $(ROBOT_LDLIBS) $(LDLIBS)

# --- Données et modèle du robot (Python) ---------------------------------
donnees:
	cd scripts && $(PYTHON) simulation.py

modele:
	cd scripts && $(PYTHON) training.py

clean:
	rm -rf $(BIN_DIR)
