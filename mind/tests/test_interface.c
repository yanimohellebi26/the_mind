// Dessine la fenêtre du robot sans écran, dans plusieurs états et tailles, et vérifie
// que l'eau atteint la dernière carte posée. Écrit des images BMP dans le dossier donné.
//
//   make test-interface

#include "../src/interface.c"

static int echecs = 0;

static Uint32 pixel(SDL_Surface *s, int x, int y) {
    return *(Uint32 *)((Uint8 *)s->pixels + y * s->pitch + x * 4) & 0xFFFFFF;
}

static void verifier(int ok, const char *quoi) {
    if (!ok) {
        echecs++;
        fprintf(stderr, "ÉCHEC : %s\n", quoi);
    }
}

static void capturer(const char *dossier, const char *nom, int w, int h, int niveau) {
    SDL_SetWindowSize(window, w, h);
    SDL_PumpEvents();
    render_scene();
    verifier(larg == w && haut == h, "la scène suit la taille de la fenêtre");
    verifier(nb_polices > 0, "les polices fournies sont chargées");

    SDL_Surface *s = SDL_CreateRGBSurfaceWithFormat(0, w, h, 32, SDL_PIXELFORMAT_ARGB8888);
    render_scene();
    SDL_RenderReadPixels(renderer, NULL, SDL_PIXELFORMAT_ARGB8888, s->pixels, s->pitch);
    // Près du bord droit : eau juste sous le niveau, ciel nettement au-dessus.
    int y = niveau_y(niveau);
    verifier(pixel(s, w - 3, y + 2) == 0xC9D8DA, "l'eau atteint la dernière carte");
    verifier(pixel(s, w - 3, y - PX(12)) == 0x0F2F38, "le ciel commence au-dessus de l'eau");
    char chemin[1024];
    snprintf(chemin, sizeof(chemin), "%s/%s-%dx%d.bmp", dossier, nom, w, h);
    verifier(SDL_SaveBMP(s, chemin) == 0, "écriture de l'image");
    SDL_FreeSurface(s);
}

int main(int argc, char *argv[]) {
    const char *dossier = argc > 1 ? argv[1] : ".";
    SDL_setenv("SDL_VIDEODRIVER", "dummy", 1);
    if (!interface_init()) return EXIT_FAILURE;

    const int robot[] = {0, 0, 31, 38, 47}, caches[] = {-1, -1, -1};
    interface_player_connected(0, "Robot");
    interface_player_connected(1, "Alice");
    interface_nouvelle_manche(5);
    interface_update_player_cards(0, robot, 5);
    interface_update_player_cards(1, caches, 3);
    const int posees[][2] = {{1, 4}, {0, 11}, {0, 12}, {1, 24}};
    for (int i = 0; i < 4; i++) interface_reveal_and_move_card(posees[i][0], posees[i][1]);
    capturer(dossier, "manche", 960, 640, 24);
    capturer(dossier, "manche", 480, 400, 24);
    capturer(dossier, "manche", 1500, 800, 24);

    const int reste[] = {0, 0, 31, 38, 0};
    interface_reveal_and_move_card(0, 47);
    interface_update_player_cards(0, reste, 5);
    interface_partie_perdue("Partie perdue");
    capturer(dossier, "perdue", 960, 640, 47);

    interface_quit();
    printf("test_interface : %d échec(s)\n", echecs);
    return echecs ? EXIT_FAILURE : EXIT_SUCCESS;
}
