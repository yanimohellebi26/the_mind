#ifndef INTERFACE_H
#define INTERFACE_H

#include <stdbool.h>

// Ouvre la fenêtre (redimensionnable). Renvoie 0 si elle n'a pas pu être créée :
// le robot joue alors sans affichage.
int interface_init();

// Les fonctions suivantes peuvent être appelées depuis n'importe quel thread.

// Rend un joueur visible et lui donne son nom (0 : le robot, 1 à 3 : les autres).
void interface_player_connected(int playerIndex, const char *playerName);

// Main d'un joueur. Celle du robot est montrée ; pour les autres, seul le nombre de
// cartes compte. Une carte à 0 a déjà été posée.
void interface_update_player_cards(int playerIndex, const int *cards, int count);

// Vide la suite des cartes posées et affiche le numéro de la manche.
void interface_nouvelle_manche(int manche);

// Affiche un message en haut de la fenêtre.
void interface_affiche_message(const char *message);

// Même chose, sur fond orange : une carte a été posée trop tôt.
void interface_partie_perdue(const char *message);

// Ajoute une carte à la suite posée : l'eau monte jusqu'à elle.
void interface_reveal_and_move_card(int playerIndex, int card);

// Boucle d'affichage, bloquante : à appeler dans le thread principal.
void interface_run_loop();

void interface_quit();

#endif
