// Fenêtre du robot, aux couleurs de la version Web : la suite croissante des cartes
// est une marée qui monte le long d'une échelle de port graduée de 1 à 50.
#include "interface.h"
#include <SDL2/SDL.h>
#include <SDL2/SDL_ttf.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define NB_JOUEURS 4
#define MAX_MAIN 100
#define MAX_VALEUR 50
#define MAX_POSEES 100
#define MAX_POLICES 32

// Dimensions de référence : tout est mis à l'échelle de la fenêtre.
static const int LARGEUR = 960;
static const int HAUTEUR = 640;

static const SDL_Color PETROLE = {0x0F, 0x2F, 0x38, 255};
static const SDL_Color ENCRE = {0x08, 0x19, 0x1E, 255};
static const SDL_Color BRUME = {0xC9, 0xD8, 0xDA, 255};
static const SDL_Color ECUME = {0xF2, 0xF6, 0xF5, 255};
static const SDL_Color NOYE = {0xE5, 0xED, 0xED, 255};
// Réservé à la prochaine carte du robot et à l'erreur.
static const SDL_Color BOUEE = {0xF0, 0x59, 0x2A, 255};

typedef enum { CHIFFRES, TEXTE } Police;
static const char *FICHIERS[] = {"BarlowCondensed-Bold.ttf", "Barlow-Medium.ttf"};

typedef struct {
    char nom[256];
    int cartes[MAX_MAIN];
    int nb_cartes;
    bool connecte;
} Joueur;

typedef struct {
    int carte;
    int joueur;
} Posee;

// État partagé entre les threads du robot et la boucle d'affichage.
static struct {
    Joueur joueurs[NB_JOUEURS];
    Posee posees[MAX_POSEES];
    int nb_posees;
    char message[256];
    bool perdu;
} etat = {.message = "En attente du serveur"};
static SDL_mutex *verrou = NULL;

static SDL_Window *window = NULL;
static SDL_Renderer *renderer = NULL;
static struct { Police police; int taille; TTF_Font *font; } polices[MAX_POLICES];
static int nb_polices = 0;

// Mesures de l'image en cours.
static int larg, haut;
static double ech;
#define PX(v) ((int)lround((v) * ech))

// --- Initialisation --------------------------------------------------------

int interface_init() {
    verrou = SDL_CreateMutex();
    if (SDL_Init(SDL_INIT_VIDEO) < 0) {
        fprintf(stderr, "Erreur SDL_Init: %s\n", SDL_GetError());
        return 0;
    }
    if (TTF_Init() == -1) {
        fprintf(stderr, "Erreur TTF_Init: %s\n", TTF_GetError());
        return 0;
    }
    window = SDL_CreateWindow("The Mind, table du robot", SDL_WINDOWPOS_CENTERED, SDL_WINDOWPOS_CENTERED,
                              LARGEUR, HAUTEUR, SDL_WINDOW_SHOWN | SDL_WINDOW_RESIZABLE);
    if (!window) {
        fprintf(stderr, "Erreur SDL_CreateWindow: %s\n", SDL_GetError());
        return 0;
    }
    SDL_SetWindowMinimumSize(window, 480, 400);
    renderer = SDL_CreateRenderer(window, -1, SDL_RENDERER_ACCELERATED | SDL_RENDERER_PRESENTVSYNC);
    if (!renderer) renderer = SDL_CreateRenderer(window, -1, SDL_RENDERER_SOFTWARE);
    if (!renderer) {
        fprintf(stderr, "Erreur SDL_CreateRenderer: %s\n", SDL_GetError());
        return 0;
    }
    return 1;
}

// Les polices sont fournies avec le jeu, dans assets/polices, à côté de bin/.
static TTF_Font *police(Police p, int taille) {
    if (taille < 8) taille = 8;
    for (int i = 0; i < nb_polices; i++) {
        if (polices[i].police == p && polices[i].taille == taille) return polices[i].font;
    }
    if (nb_polices == MAX_POLICES) return polices[0].font;

    char chemin[1024];
    char *base = SDL_GetBasePath(); // dossier de l'exécutable
    snprintf(chemin, sizeof(chemin), "%s../assets/polices/%s", base ? base : "", FICHIERS[p]);
    SDL_free(base);
    TTF_Font *font = TTF_OpenFont(chemin, taille);
    if (!font) {
        static bool signale = false;
        if (!signale) fprintf(stderr, "Erreur TTF_OpenFont: %s\n", TTF_GetError());
        signale = true;
        return NULL;
    }
    polices[nb_polices].police = p;
    polices[nb_polices].taille = taille;
    polices[nb_polices].font = font;
    nb_polices++;
    return font;
}

static void fermer_polices(void) {
    for (int i = 0; i < nb_polices; i++) TTF_CloseFont(polices[i].font);
    nb_polices = 0;
}

// --- État, mis à jour par les threads du robot -------------------------------

static void copier_texte(char *dest, size_t taille, const char *texte) {
    snprintf(dest, taille, "%s", texte);
}

void interface_player_connected(int playerIndex, const char *playerName) {
    if (playerIndex < 0 || playerIndex >= NB_JOUEURS) return;
    SDL_LockMutex(verrou);
    copier_texte(etat.joueurs[playerIndex].nom, sizeof(etat.joueurs[playerIndex].nom), playerName);
    etat.joueurs[playerIndex].connecte = true;
    SDL_UnlockMutex(verrou);
}

void interface_update_player_cards(int playerIndex, const int *cards, int count) {
    if (playerIndex < 0 || playerIndex >= NB_JOUEURS) return;
    if (count > MAX_MAIN) count = MAX_MAIN;
    SDL_LockMutex(verrou);
    etat.joueurs[playerIndex].nb_cartes = count;
    memcpy(etat.joueurs[playerIndex].cartes, cards, count * sizeof(cards[0]));
    SDL_UnlockMutex(verrou);
}

void interface_nouvelle_manche(int manche) {
    SDL_LockMutex(verrou);
    etat.nb_posees = 0;
    etat.perdu = false;
    snprintf(etat.message, sizeof(etat.message), "Manche %d", manche);
    SDL_UnlockMutex(verrou);
}

void interface_affiche_message(const char *message) {
    SDL_LockMutex(verrou);
    copier_texte(etat.message, sizeof(etat.message), message);
    SDL_UnlockMutex(verrou);
}

void interface_partie_perdue(const char *message) {
    interface_affiche_message(message);
    SDL_LockMutex(verrou);
    etat.perdu = true;
    SDL_UnlockMutex(verrou);
}

void interface_reveal_and_move_card(int playerIndex, int card) {
    if (playerIndex < 0 || playerIndex >= NB_JOUEURS) return;
    SDL_LockMutex(verrou);
    if (etat.nb_posees < MAX_POSEES) {
        etat.posees[etat.nb_posees].carte = card;
        etat.posees[etat.nb_posees].joueur = playerIndex;
        etat.nb_posees++;
    }
    SDL_UnlockMutex(verrou);
}

// --- Dessin ------------------------------------------------------------------

static void rect(int x, int y, int w, int h, SDL_Color c) {
    SDL_SetRenderDrawColor(renderer, c.r, c.g, c.b, 255);
    SDL_Rect r = {x, y, w, h};
    SDL_RenderFillRect(renderer, &r);
}

static void cadre(int x, int y, int w, int h, int trait, SDL_Color bord, SDL_Color fond) {
    rect(x, y, w, h, bord);
    rect(x + trait, y + trait, w - 2 * trait, h - 2 * trait, fond);
}

// Écrit un texte ; ax vaut 0 (aligné à gauche), 1 (centré) ou 2 (à droite). La
// hauteur y est le milieu du texte. Au-delà de largeur_max, il est resserré.
static void texte(const char *t, Police p, int taille, int x, int y, int ax, int largeur_max, SDL_Color c) {
    TTF_Font *font = police(p, taille);
    if (!font || !t[0]) return;
    SDL_Surface *surface = TTF_RenderUTF8_Blended(font, t, c);
    if (!surface) return;
    SDL_Texture *texture = SDL_CreateTextureFromSurface(renderer, surface);
    int w = surface->w, h = surface->h;
    SDL_FreeSurface(surface);
    if (!texture) return;
    if (largeur_max > 0 && w > largeur_max) {
        h = h * largeur_max / w;
        w = largeur_max;
    }
    SDL_Rect dst = {x - ax * w / 2, y - h / 2, w, h};
    SDL_RenderCopy(renderer, texture, NULL, &dst);
    SDL_DestroyTexture(texture);
}

static void nombre(int n, int taille, int x, int y, int ax, SDL_Color c) {
    char t[16];
    snprintf(t, sizeof(t), "%d", n);
    texte(t, CHIFFRES, taille, x, y, ax, 0, c);
}

static int sommet, pied; // ordonnées des graduations 50 et 0

static int niveau_y(int n) {
    return pied - (pied - sommet) * n / MAX_VALEUR;
}

static void dessiner_eau(int y) {
    rect(0, y, larg, haut - y, BRUME);
    int pas = PX(2) > 0 ? PX(2) : 1;
    for (int x = 0; x < larg; x += pas) {
        int h = (int)lround(3.5 * ech * (1 + sin(x / (9.0 * ech))));
        rect(x, y - h, pas, h, BRUME);
    }
}

static void dessiner_echelle(int cx, int demi, int surface) {
    int bas = pied + PX(26);
    rect(cx - demi, sommet - PX(10), 2 * demi, bas - sommet + PX(10), ECUME);
    rect(cx - demi, surface, 2 * demi, bas - surface, NOYE);
    for (int n = 1; n <= MAX_VALEUR; n++) {
        int y = niveau_y(n);
        rect(n % 2 ? cx - demi : cx + demi - PX(8), y, PX(8), niveau_y(n - 1) - y, PETROLE);
        if (n % 10 == 0) {
            rect(cx - demi, y, 2 * demi, 1 + PX(1), PETROLE);
            nombre(n, PX(19), cx, y + PX(12), 1, PETROLE);
        } else if (n % 5 == 0) {
            rect(cx - demi, y, PX(15), 1 + PX(1), PETROLE);
        }
    }
}

// Cartes déjà posées : celles du robot à gauche, celles des autres à droite. Les
// fanions trop proches sont écartés ; un trait les relie à leur graduation.
static void dessiner_fanions(int cx, int demi) {
    const int h = PX(24), w = PX(36), patte = PX(24);
    for (int cote = 0; cote < 2; cote++) {
        int indices[MAX_POSEES], ys[MAX_POSEES], n = 0;
        for (int i = 0; i < etat.nb_posees; i++) {
            if ((etat.posees[i].joueur != 0) != cote) continue;
            int j = n++;
            while (j > 0 && etat.posees[indices[j - 1]].carte < etat.posees[i].carte) {
                indices[j] = indices[j - 1];
                j--;
            }
            indices[j] = i;
        }
        for (int k = 0; k < n; k++) {
            ys[k] = niveau_y(etat.posees[indices[k]].carte);
            if (k > 0 && ys[k] < ys[k - 1] + h + PX(2)) ys[k] = ys[k - 1] + h + PX(2);
        }
        for (int k = n - 1; k >= 0; k--) {
            int max = k == n - 1 ? pied + PX(14) : ys[k + 1] - h - PX(2);
            if (ys[k] > max) ys[k] = max;
        }
        for (int k = 0; k < n; k++) {
            const Posee *p = &etat.posees[indices[k]];
            int bord = cote ? cx + demi : cx - demi;
            int x = cote ? bord + patte : bord - patte - w;
            SDL_SetRenderDrawColor(renderer, PETROLE.r, PETROLE.g, PETROLE.b, 255);
            for (int e = 0; e <= PX(1); e++)
                SDL_RenderDrawLine(renderer, bord, niveau_y(p->carte) + e, cote ? x : x + w, ys[k] + e);
            if (cote) cadre(x, ys[k] - h / 2, w, h, 1 + PX(1), PETROLE, ECUME);
            else rect(x, ys[k] - h / 2, w, h, PETROLE);
            nombre(p->carte, PX(20), x + w / 2, ys[k], 1, cote ? PETROLE : ECUME);
        }
    }
}

// Main du robot, face visible : sa prochaine carte est en orange.
static void dessiner_main(const Joueur *robot, int y_milieu) {
    int cartes[MAX_MAIN], n = 0, plus_petite = 0;
    for (int i = 0; i < robot->nb_cartes; i++) {
        if (robot->cartes[i] <= 0) continue; // déjà posée
        cartes[n++] = robot->cartes[i];
        if (!plus_petite || robot->cartes[i] < plus_petite) plus_petite = robot->cartes[i];
    }
    for (int i = 1; i < n; i++) { // dans l'ordre croissant
        for (int j = i; j > 0 && cartes[j - 1] > cartes[j]; j--) {
            int t = cartes[j]; cartes[j] = cartes[j - 1]; cartes[j - 1] = t;
        }
    }
    const int w = PX(62), h = PX(88), ecart = PX(10);
    int x = larg / 2 - (n * w + (n - 1) * ecart) / 2;
    for (int i = 0; i < n; i++, x += w + ecart) {
        bool prochaine = cartes[i] == plus_petite;
        int grandi = prochaine ? PX(6) : 0;
        int y = y_milieu - h / 2 - grandi, hc = h + 2 * grandi;
        cadre(x, y, w, hc, 1 + PX(1), prochaine ? ENCRE : PETROLE, prochaine ? BOUEE : ECUME);
        if (!prochaine) { // la carte porte son propre niveau d'eau
            int eau = (hc - 2 * (1 + PX(1))) * cartes[i] / MAX_VALEUR;
            rect(x + 1 + PX(1), y + hc - 1 - PX(1) - eau, w - 2 * (1 + PX(1)), eau, BRUME);
        }
        nombre(cartes[i], PX(46), x + w / 2, y + hc / 2, 1, prochaine ? ENCRE : PETROLE);
    }
}

// Autres joueurs : nom et cartes face cachée, en haut à droite.
static void dessiner_autres(int droite) {
    int y = PX(34);
    for (int p = 1; p < NB_JOUEURS; p++) {
        const Joueur *j = &etat.joueurs[p];
        if (!j->connecte) continue;
        texte(j->nom, CHIFFRES, PX(28), droite, y, 2, PX(220), ECUME);
        int x = droite;
        for (int i = 0; i < j->nb_cartes; i++) {
            x -= PX(22);
            cadre(x, y + PX(20), PX(22), PX(32), 1 + PX(1), PETROLE, BRUME);
            x -= PX(4);
        }
        y += PX(76);
    }
}

static void render_scene() {
    SDL_GetRendererOutputSize(renderer, &larg, &haut);
    double e = fmin(larg / (double)LARGEUR, haut / (double)HAUTEUR);
    if (e != ech) {
        fermer_polices(); // une taille de police par échelle
        ech = e;
    }
    SDL_LockMutex(verrou);
    const Posee *derniere = etat.nb_posees ? &etat.posees[etat.nb_posees - 1] : NULL;
    const int marge = PX(30), cx = larg / 2, demi = PX(36);
    const int quai = haut - PX(150);
    sommet = PX(66); // sous le message et les noms, même marée haute
    pied = quai - PX(34);
    int surface = niveau_y(derniere ? derniere->carte : 0);

    rect(0, 0, larg, haut, PETROLE);
    dessiner_eau(surface);
    dessiner_echelle(cx, demi, surface);
    dessiner_fanions(cx, demi);

    // Dernière carte posée, en très grand, au ras de l'eau (ou juste dessous si elle est haute).
    int gauche = cx - demi - PX(24 + 36 + 26);
    if (derniere) {
        bool dessus = surface > PX(180);
        nombre(derniere->carte, PX(130), gauche, surface + (dessus ? -PX(52) : PX(66)), 2, dessus ? ECUME : PETROLE);
    }

    // Message : sur un aplat orange si la partie est perdue.
    if (etat.perdu) rect(0, 0, PX(270), PX(68), BOUEE);
    texte(etat.message, CHIFFRES, PX(34), marge, PX(34), 0, PX(230), etat.perdu ? ENCRE : ECUME);
    dessiner_autres(larg - marge);

    const Joueur *robot = &etat.joueurs[0];
    texte(robot->nom, CHIFFRES, PX(30), marge, quai + PX(56), 0, PX(230), PETROLE);
    if (derniere) {
        char ligne[320];
        snprintf(ligne, sizeof(ligne), "%s a posé le %d", etat.joueurs[derniere->joueur].nom, derniere->carte);
        texte(ligne, TEXTE, PX(17), marge, quai + PX(86), 0, PX(230), PETROLE);
    }
    dessiner_main(robot, quai + PX(76));
    SDL_UnlockMutex(verrou);

    SDL_RenderPresent(renderer);
}

void interface_run_loop() {
    int running = 1;
    SDL_Event e;

    while (running) {
        while (SDL_PollEvent(&e)) {
            if (e.type == SDL_QUIT) {
                running = 0;
            }
        }
        if (renderer) render_scene();
        SDL_Delay(50);
    }
    interface_quit();
}

void interface_quit() {
    fermer_polices();
    if (renderer) SDL_DestroyRenderer(renderer);
    renderer = NULL;

    if (window) SDL_DestroyWindow(window);
    window = NULL;

    TTF_Quit();
    SDL_Quit();
}
