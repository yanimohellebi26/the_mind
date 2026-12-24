import { describe, expect, it } from 'vitest';
import { cadrerSujet, etendue } from '../src/scene/cadrage';

/** Même colonne que --marge et --colonne dans style.css. */
const bordTexte = (l: number) => 56 + Math.min(560, Math.max(340, l * 0.37));

describe('cadrage à côté du texte', () => {
  const tailles = [[1024, 768], [1100, 800], [1280, 720], [1280, 800], [1366, 768], [1440, 900], [1600, 900], [1600, 1200]];
  for (const vue of ['accueil', 'fin'] as const) {
    it.each(tailles)(`${vue} : le robot ne touche ni le texte ni le bord en %ix%i`, (l, h) => {
      const { zoom, decalage } = cadrerSujet(vue, l, h, bordTexte(l));
      const [min, max] = etendue(vue, l, h).map((x) => l / 2 + (x - l / 2) * zoom + decalage);
      expect(min).toBeGreaterThanOrEqual(bordTexte(l) + 27);
      expect(max).toBeLessThanOrEqual(l - 27);
      expect(zoom).toBeGreaterThan(0.5);
    });
  }
});
