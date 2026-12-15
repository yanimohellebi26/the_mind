#ifndef RESEAU_H
#define RESEAU_H

#include <stdlib.h>

// Port TCP par défaut du serveur ; la variable d'environnement THE_MIND_PORT
// le remplace (utile pour lancer plusieurs parties ou les tests en parallèle).
#define PORT 8080

static inline int port_du_jeu(void)
{
    const char *valeur = getenv("THE_MIND_PORT");
    int port = (valeur != NULL) ? atoi(valeur) : 0;
    return (port > 0 && port < 65536) ? port : PORT;
}

// Adresse IPv4 du serveur, côté clients ; THE_MIND_HOTE la remplace pour
// jouer depuis une autre machine du réseau.
static inline const char *hote_du_jeu(void)
{
    const char *valeur = getenv("THE_MIND_HOTE");
    return (valeur != NULL && valeur[0] != '\0') ? valeur : "127.0.0.1";
}

#endif // RESEAU_H
