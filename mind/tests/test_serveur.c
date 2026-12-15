// Tests unitaires des fonctions pures du serveur (sans réseau).
// serveur.c est inclus tel quel, sa fonction main étant renommée.
//
//   make test-c

#define main serveur_main
#include "../src/serveur.c"
#undef main

static int echecs = 0;
static int verifications = 0;

#define VERIFIE(condition)                                                    \
    do                                                                        \
    {                                                                         \
        verifications++;                                                      \
        if (!(condition))                                                     \
        {                                                                     \
            echecs++;                                                         \
            fprintf(stderr, "ÉCHEC %s:%d : %s\n", __FILE__, __LINE__,         \
                    #condition);                                              \
        }                                                                     \
    } while (0)

// genere() distribue des cartes toutes différentes, entre 1 et MAX_CARTES.
static void test_genere_cartes_distinctes_dans_l_intervalle(void)
{
    int vues[MAX_CARTES + 1] = {0};
    memset(cartes_generes, 0, sizeof(cartes_generes));
    srand(1234);

    // On tire tout le paquet : chaque valeur doit sortir exactement une fois.
    for (int i = 0; i < MAX_CARTES; i++)
    {
        int carte = genere();
        VERIFIE(carte >= 1 && carte <= MAX_CARTES);
        if (carte >= 1 && carte <= MAX_CARTES)
            vues[carte]++;
    }
    for (int v = 1; v <= MAX_CARTES; v++)
        VERIFIE(vues[v] == 1);
}

// Règle du jeu : une manche est perdue dès qu'une carte est posée avant une plus petite.
static void test_ordre_des_cartes(void)
{
    const int croissant[] = {3, 10, 42, 50};
    VERIFIE(premiere_carte_mal_placee(croissant, 4) == 0);

    const int inversion[] = {3, 42, 10, 50};
    VERIFIE(premiere_carte_mal_placee(inversion, 4) == 42);

    const int deux_erreurs[] = {30, 20, 10};
    VERIFIE(premiere_carte_mal_placee(deux_erreurs, 3) == 30);

    const int une_carte[] = {7};
    VERIFIE(premiere_carte_mal_placee(une_carte, 1) == 0);
    VERIFIE(premiere_carte_mal_placee(croissant, 0) == 0);
}

// Le nombre de parties envoyé par un client ne peut pas dépasser MAX_PARTIES
// (taille des tableaux de statistiques).
static void test_nombre_de_parties_borne(void)
{
    VERIFIE(nombre_parties_demande("1") == 1);
    VERIFIE(nombre_parties_demande("2") == 2);
    VERIFIE(nombre_parties_demande("0") == MAX_PARTIES);
    VERIFIE(nombre_parties_demande("-3") == MAX_PARTIES);
    VERIFIE(nombre_parties_demande("999") == MAX_PARTIES);
    VERIFIE(nombre_parties_demande("abc") == MAX_PARTIES);
    VERIFIE(nombre_parties_demande("") == MAX_PARTIES);
}

int main(void)
{
    test_genere_cartes_distinctes_dans_l_intervalle();
    test_ordre_des_cartes();
    test_nombre_de_parties_borne();

    printf("test_serveur : %d vérifications, %d échec(s)\n", verifications, echecs);
    return echecs == 0 ? EXIT_SUCCESS : EXIT_FAILURE;
}
