// localStorage peut être bloqué (navigation privée) : le jeu marche alors sans mémoire.
export function lire(cle: string): string | null {
  try {
    return localStorage.getItem(`the-mind-${cle}`);
  } catch {
    return null;
  }
}

export function ecrire(cle: string, valeur: string): void {
  try {
    localStorage.setItem(`the-mind-${cle}`, valeur);
  } catch {
    // rien à faire
  }
}
