#include "../include/joueur_robot.h"
#include "../include/interface.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <pthread.h>
#include <arpa/inet.h>
#include <netinet/in.h>
#include <sys/socket.h>

#ifndef MAX_CARTES
#define MAX_CARTES 100
#endif

#ifndef PORT
#define PORT 12345
#endif

int sockfd;
pthread_t thread_envoi, thread_reception;
int autorisation_envoyer = 0;
int manche = 0;
int valide = 1;
int mescartes[MAX_CARTES];
int derniere_carte_jouee = 0; // 0 : aucune carte posée dans la manche
static char robot_name[250]; 


// Variable globale pour le nombre total de joueurs, robot inclus
int nbjoueur = 2; // Ajustez manuellement selon vos besoins (2 à 4 par exemple)

// Pour chaque joueur autre que le robot, on gère un deck fictif
// On suppose nbjoueur max = 4, donc 3 autres joueurs max
static int autre_joueur_connecte[3] = {0,0,0};
static int autre_joueur_nomme[3] = {0,0,0};
static int other_player_deck[3][MAX_CARTES];
static int other_player_count[3] = {0,0,0};

// Le serveur met jusqu'à 2 s à relayer une carte : deux cartes envoyées plus vite
// lui arriveraient collées (« 1213 »).
#define DELAI_MINI 2.1

// État partagé entre le thread qui joue et celui qui reçoit. « evenements » compte
// les cartes de l'autre joueur et les distributions : s'il change pendant que le
// robot attend, le robot reprend sa décision avec la nouvelle table.
static pthread_mutex_t verrou = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t changement;
static unsigned evenements = 0;
static double dernier_evenement = 0; // dernière carte posée ou fin de la distribution
static double dernier_envoi = 0;

// Attentes observées chez l'autre joueur depuis le début de la session.
static double somme_delais = 0;
static int somme_ecarts = 0;
static int observations = 0;
static int cartes_des_autres = 0; // cartes que les autres joueurs ont encore en main

static double maintenant(void) {
    struct timespec t;
    clock_gettime(CLOCK_MONOTONIC, &t);
    return t.tv_sec + t.tv_nsec / 1e9;
}

// Dort jusqu'à l'échéance ; renvoie 0 si la table a changé entre-temps.
// À appeler avec le verrou.
static int attendre_jusqua(double echeance, unsigned tour) {
    struct timespec t;
    t.tv_sec = (time_t)echeance;
    t.tv_nsec = (long)((echeance - t.tv_sec) * 1e9);
    while (valide && evenements == tour && maintenant() < echeance)
        pthread_cond_timedwait(&changement, &verrou, &t);
    return valide && evenements == tour;
}


// Ajoute (une seule fois) le dossier contenant decision.py au sys.path de
// l'interpréteur embarqué. Par défaut "../src", le robot étant lancé depuis bin/ ;
// la variable d'environnement THE_MIND_SRC permet de le changer.
static void ajouter_dossier_decision(void) {
    static int deja_fait = 0;
    if (deja_fait) return;
    const char *dossier = getenv("THE_MIND_SRC");
    if (dossier == NULL || dossier[0] == '\0') dossier = "../src";
    PyObject *sys_path = PySys_GetObject("path"); // référence empruntée
    PyObject *chemin = PyUnicode_DecodeFSDefault(dossier);
    if (sys_path != NULL && chemin != NULL) PyList_Append(sys_path, chemin);
    Py_XDECREF(chemin);
    deja_fait = 1;
}

double decision_jouer_ou_attendre(int derniere_carte, int plus_petite_carte, double delais, int ecarts, int n) {
    PyObject *pName, *pModule, *pFunc;
    PyObject *pArgs, *pValue;
    double temps_attente = -1.0;

    ajouter_dossier_decision();

    pName = PyUnicode_DecodeFSDefault("decision");
    pModule = PyImport_Import(pName);
    Py_DECREF(pName);
    if (pModule != NULL) {
        pFunc = PyObject_GetAttrString(pModule, "predict");
        if (pFunc && PyCallable_Check(pFunc)) {
            // Même ordre que la signature Python.
            pArgs = Py_BuildValue("(iidii)", derniere_carte, plus_petite_carte, delais, ecarts, n);

            pValue = PyObject_CallObject(pFunc, pArgs);
            Py_DECREF(pArgs);

            if (pValue != NULL) {
                temps_attente = (double)PyFloat_AsDouble(pValue);
                Py_DECREF(pValue);
            } else {
                PyErr_Print();
                fprintf(stderr, "Erreur lors de l'appel de la fonction predict\n");
            }
        } else {
            PyErr_Print();
            fprintf(stderr, "La fonction predict n'a pas été trouvée ou n'est pas appelable\n");
        }
        Py_XDECREF(pFunc);
        Py_DECREF(pModule);
    } else {
        PyErr_Print();
        fprintf(stderr, "Le module decision n'a pas pu être importé\n");
    }

    return temps_attente;
}

int trouver_plus_petite_carte() {
    int min_carte = 101;
    for (int i = 0; i < manche; i++) {
        if (mescartes[i] < min_carte && mescartes[i] != 0) {
            min_carte = mescartes[i];
        }
    }
    return min_carte;
}

void *threadEnvoi(void *arg) {
    Py_Initialize();
    pthread_mutex_lock(&verrou);
    while (valide) {
        int carte = trouver_plus_petite_carte();
        if (!autorisation_envoyer || carte == 101) {
            pthread_cond_wait(&changement, &verrou);
            continue;
        }

        unsigned tour = evenements;
        double temps_attente = DELAI_MINI;
        // Si l'autre joueur n'a plus de carte, il n'y a plus rien à attendre.
        if (cartes_des_autres > 0) {
            int derniere = derniere_carte_jouee, ecarts = somme_ecarts, n = observations;
            double delais = somme_delais;
            pthread_mutex_unlock(&verrou); // la réception continue pendant l'appel Python
            temps_attente = decision_jouer_ou_attendre(derniere, carte, delais, ecarts, n);
            pthread_mutex_lock(&verrou);
            if (evenements != tour) continue;
        }
        printf("Robot réfléchit pendant %.2f secondes...\n", temps_attente);
        // Prédiction impossible (-1) : une seconde par point d'écart.
        if (temps_attente < 0) temps_attente = carte - derniere_carte_jouee;

        double echeance = dernier_evenement + temps_attente;
        if (echeance < dernier_envoi + DELAI_MINI) echeance = dernier_envoi + DELAI_MINI;
        if (!attendre_jusqua(echeance, tour)) continue;

        char texte[16];
        snprintf(texte, sizeof(texte), "%d", carte);
        send(sockfd, texte, strlen(texte), 0);
        printf("Carte envoyée par le robot : %s\n", texte);

        derniere_carte_jouee = carte;
        dernier_evenement = dernier_envoi = maintenant();
        for (int i = 0; i < manche; i++) {
            if (mescartes[i] == carte) mescartes[i] = 0;
        }
        interface_reveal_and_move_card(0, carte);
        interface_update_player_cards(0, mescartes, manche);
    }
    pthread_mutex_unlock(&verrou);
    Py_Finalize();
    return NULL;
}

// Carte posée par l'autre joueur : son attente renseigne sur son rythme, sauf si
// le robot n'a plus de carte (l'autre pose alors le reste sans attendre).
static void observer_carte(int carte, double instant) {
    int ecart = carte - derniere_carte_jouee;
    if (ecart > 0 && trouver_plus_petite_carte() != 101) {
        somme_delais += instant - dernier_evenement;
        somme_ecarts += ecart;
        observations++;
    }
    derniere_carte_jouee = carte;
    dernier_evenement = instant;
    if (cartes_des_autres > 0) cartes_des_autres--;
    evenements++;
    pthread_cond_signal(&changement);
}

void *threadReception(void *arg) {
    char message[256];
    int len;
    while (valide) {
        memset(message, 0, sizeof(message));
        len = recv(sockfd, message, sizeof(message) - 1, 0);
        double instant = maintenant();
        if (len <= 0) { // serveur arrêté
            pthread_mutex_lock(&verrou);
            valide = 0;
            pthread_cond_signal(&changement);
            pthread_mutex_unlock(&verrou);
            interface_affiche_message("Connexion perdue");
        } else {
            message[len] = '\0';
            if (strcmp(message, "SIGNAL") == 0) {
                int n = 0, cartes[MAX_CARTES];
                recv(sockfd, &n, sizeof(n), MSG_WAITALL);
                if (n < 0 || n > MAX_CARTES) n = 0;
                for (int i = 0; i < n; i++) {
                    recv(sockfd, &cartes[i], sizeof(cartes[i]), MSG_WAITALL);
                }
                pthread_mutex_lock(&verrou);
                manche = n;
                memcpy(mescartes, cartes, n * sizeof(cartes[0]));
                printf("Signal reçu. Cartes distribuées pour le robot :\n");
                for (int i = 0; i < manche; i++) {
                    printf("carte%d : %d  ", i + 1, mescartes[i]);
                }
                printf("\n");
                interface_nouvelle_manche(manche);
                interface_update_player_cards(0, mescartes, manche);

                // Connecter et attribuer des decks face cachée aux autres joueurs
                for (int p = 1; p < nbjoueur; p++) {
                    int idx = p - 1; // index dans autre_joueur_connecte
                    if (!autre_joueur_connecte[idx]) {
                        char autre_nom[50];
                        snprintf(autre_nom, sizeof(autre_nom), "Joueur %d", p + 1);
                        interface_player_connected(p, autre_nom);
                        autre_joueur_connecte[idx] = 1;
                    }
                    // À chaque manche, l'autre joueur reçoit autant de cartes que le robot.
                    for (int i = 0; i < manche; i++) {
                        other_player_deck[idx][i] = -1;  // cartes face cachée
                    }
                    other_player_count[idx] = manche;
                    interface_update_player_cards(p, other_player_deck[idx], other_player_count[idx]);
                }
                cartes_des_autres = manche * (nbjoueur - 1);
                derniere_carte_jouee = 0;
                dernier_evenement = maintenant();
                autorisation_envoyer = 1;
                evenements++;
                pthread_cond_signal(&changement);
                pthread_mutex_unlock(&verrou);

            } else if (strcmp(message, "GAGNE") == 0) {
                printf("Partie gagnée\n");
                interface_affiche_message("Partie gagnée");
            } else if (strcmp(message, "DEBUT") == 0) {
                printf("DEBUT DE PARTIE\n");
                interface_affiche_message("Début de la partie");
            } else if (strcmp(message, "FIN") == 0) {
                printf("FIN DE PARTIE\n");
            } else if (strcmp(message, "PERDU") == 0) {
                printf("Manche Perdue\n");
                interface_partie_perdue("Partie perdue");
            } else if (strcmp(message, "FINS") == 0) {
                printf("C'est fini\n");
                pthread_mutex_lock(&verrou);
                valide = 0;
                pthread_cond_signal(&changement);
                pthread_mutex_unlock(&verrou);
                break;
            } else {
                // La table change dès maintenant : le nom n'arrive qu'une seconde plus tard.
                int played_card = atoi(message);
                pthread_mutex_lock(&verrou);
                observer_carte(played_card, instant);
                pthread_mutex_unlock(&verrou);

                char nom[250];
                memset(nom, 0, sizeof(nom));
                recv(sockfd, nom, sizeof(nom) - 1, 0);
                printf("%s a joué: %s \n", nom, message);

                // Déterminer le playerIndex du joueur à partir du nom ou d'une autre logique.
                int other_player_index = -1;
                for (int p = 1; p < nbjoueur; p++) {
                    char expectedName[50];
                    snprintf(expectedName, sizeof(expectedName), "Joueur%d", p);
                    if (strcmp(nom, expectedName) == 0) {
                        other_player_index = p;
                        break;
                    }
                }

                // Si on n'a pas trouvé, par défaut playerIndex=1 s'il n'y a que 2 joueurs.
                if (other_player_index == -1 && nbjoueur == 2) {
                    other_player_index = 1;
                }

                if (other_player_index != -1) {
                    // Le vrai nom n'est connu qu'à la première carte posée.
                    if (nom[0] != '\0' && !autre_joueur_nomme[other_player_index - 1]) {
                        interface_player_connected(other_player_index, nom);
                        autre_joueur_nomme[other_player_index - 1] = 1;
                    }
                    int idx = other_player_index - 1;
                    // Une carte cachée de moins dans la main de ce joueur.
                    if (other_player_count[idx] > 0) other_player_count[idx]--;
                    interface_reveal_and_move_card(other_player_index, played_card);
                    interface_update_player_cards(other_player_index, other_player_deck[idx], other_player_count[idx]);
                }
            }
        }
    }
    return NULL;
}

int main(int argc, char *argv[]) {
    struct sockaddr_in serv_addr;

    // Affichage ligne par ligne, même quand la sortie est un tube.
    setvbuf(stdout, NULL, _IOLBF, 0);

    // Vous pouvez changer nbjoueur manuellement ici
    // nbjoueur = 4 par exemple si vous voulez 4 joueurs total
    nbjoueur = 2; // Valeur par défaut, modifiez comme vous le souhaitez
    // Vous pouvez aussi le lire depuis argv si vous le voulez
    // if (argc > 2) nbjoueur = atoi(argv[2]);

    if (!interface_init()) fprintf(stderr, "Pas de fenêtre : le robot joue sans affichage\n");

    for (int i = 0; i < MAX_CARTES; i++) {
        mescartes[i] = 0;
    }

    if ((sockfd = socket(AF_INET, SOCK_STREAM, 0)) < 0) {
        perror("Erreur de création du socket");
        return -1;
    }

    serv_addr.sin_family = AF_INET;
    serv_addr.sin_port = htons(port_du_jeu());

    if (inet_pton(AF_INET, hote_du_jeu(), &serv_addr.sin_addr) <= 0) {
        perror("Adresse invalide / non supportée");
        return -1;
    }

    if (connect(sockfd, (struct sockaddr *)&serv_addr, sizeof(serv_addr)) < 0) {
        perror("Connexion échouée");
        return -1;
    }

    printf("Connecté au serveur\n");

    if (argc > 1) {
        strncpy(robot_name, argv[1], sizeof(robot_name)-1);
        robot_name[sizeof(robot_name)-1] = '\0';
    } else {
        strncpy(robot_name, "Robot", sizeof(robot_name)-1);
        robot_name[sizeof(robot_name)-1] = '\0';
    }

    send(sockfd, robot_name, strlen(robot_name), 0);
    sleep(1);
    char nombre_parties[] = "2";
    send(sockfd, nombre_parties, strlen(nombre_parties), 0);

    interface_player_connected(0, robot_name);

    pthread_condattr_t horloge;
    pthread_condattr_init(&horloge);
    pthread_condattr_setclock(&horloge, CLOCK_MONOTONIC);
    pthread_cond_init(&changement, &horloge);

    pthread_create(&thread_envoi, NULL, threadEnvoi, NULL);
    pthread_create(&thread_reception, NULL, threadReception, NULL);

    interface_run_loop();

    pthread_join(thread_envoi, NULL);
    pthread_join(thread_reception, NULL);

    close(sockfd);
    return 0;
}
