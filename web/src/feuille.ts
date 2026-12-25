// Feuille de marégraphe de fin de partie : écart en abscisse, attente en ordonnée.
import { rythmeMoyen, type Faute, type HeureDeNuit, type Joueur, type Pose } from './partie';
import type { textes } from './textes';

type Textes = (typeof textes)[keyof typeof textes];

function pasRond(max: number): number {
  return [1, 2, 5, 10, 20].find((p) => max / p <= 6) ?? 50;
}

export function dessinerFeuille(cadre: HTMLElement, historique: readonly Pose[], fautes: readonly Faute[], t: Textes): void {
  const faute = fautes.at(-1) ?? null;
  const ratees = new Set(fautes.map((f) => f.pose));
  const attendues = historique.filter((p) => !p.libre);
  if (!attendues.length) {
    cadre.innerHTML = `<p>${t.vide}</p>`;
    return;
  }
  // Une carte posée trop tôt reste sur la feuille, mais ne compte pas dans votre rythme : le robot n'en apprend rien.
  const rythme = (qui: Joueur) => rythmeMoyen(attendues.filter((p) => qui === 'robot' || !ratees.has(p)), qui);
  const largeur = Math.max(280, cadre.clientWidth || 640);
  const hauteur = Math.round(Math.min(440, Math.max(270, largeur * 0.62)));
  const [g, d, h, b] = [38, 14, 14, 48];
  const pasX = pasRond(Math.max(...attendues.map((p) => p.ecart)));
  const pasY = pasRond(Math.max(1, ...attendues.map((p) => p.attente)));
  const maxX = Math.ceil((Math.max(...attendues.map((p) => p.ecart)) + pasX * 0.15) / pasX) * pasX;
  const maxY = Math.ceil((Math.max(1, ...attendues.map((p) => p.attente)) + pasY * 0.15) / pasY) * pasY;
  const x = (v: number) => g + (v / maxX) * (largeur - g - d);
  const y = (v: number) => hauteur - b - (v / maxY) * (hauteur - h - b);

  // Papier millimétré : dix divisions fines par graduation.
  const fin: string[] = [];
  for (let v = 0; v <= maxX + 1e-6; v += pasX / 5) fin.push(`M${x(v).toFixed(1)} ${y(maxY)}V${y(0)}`);
  for (let v = 0; v <= maxY + 1e-6; v += pasY / 5) fin.push(`M${x(0)} ${y(v).toFixed(1)}H${x(maxX)}`);
  const fort: string[] = [];
  const chiffres: string[] = [];
  for (let v = 0; v <= maxX; v += pasX) {
    fort.push(`M${x(v).toFixed(1)} ${y(maxY)}V${y(0)}`);
    chiffres.push(`<text x="${x(v).toFixed(1)}" y="${y(0) + 18}" text-anchor="middle">${v}</text>`);
  }
  for (let v = 0; v <= maxY; v += pasY) {
    fort.push(`M${x(0)} ${y(v).toFixed(1)}H${x(maxX)}`);
    chiffres.push(`<text x="${g - 8}" y="${(y(v) + 5).toFixed(1)}" text-anchor="end">${v}</text>`);
  }

  const joueurs: Joueur[] = ['vous', 'robot'];
  const traces = joueurs.map((qui) => {
    const r = rythme(qui);
    if (r === null) return '';
    const bout = Math.min(maxX, maxY / Math.max(r, 1e-6));
    return `<path class="trace ${qui}" pathLength="1" d="M${x(0)} ${y(0)}L${x(bout).toFixed(1)} ${y(r * bout).toFixed(1)}"/>`;
  });
  const points = attendues.map((p) => {
    const [cx, cy] = [x(p.ecart), y(p.attente)];
    const classe = `point ${p.qui}${ratees.has(p) ? ' rate' : ''}`;
    return p.qui === 'vous'
      ? `<circle class="${classe}" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="6"/>`
      : `<rect class="${classe}" x="${(cx - 5.5).toFixed(1)}" y="${(cy - 5.5).toFixed(1)}" width="11" height="11"/>`;
  });
  let etiquette = '';
  if (faute) {
    const [cx, cy] = [x(faute.pose.ecart), y(faute.pose.attente)];
    const aGauche = cx > largeur * 0.6;
    etiquette = `<text class="etiquette" x="${(cx + (aGauche ? -13 : 13)).toFixed(1)}" y="${Math.max(h + 14, cy - 11).toFixed(1)}" text-anchor="${aGauche ? 'end' : 'start'}">${t.trop(faute.pose.carte)}</text>`;
  }
  const legende = joueurs.map((qui) => {
    const r = rythme(qui);
    const forme = qui === 'vous' ? '<circle class="point vous" cx="22" cy="9" r="6"/>' : '<rect class="point robot" x="16.500" y="3.500" width="11" height="11"/>';
    return `<li><svg viewBox="0 0 44 18" width="44" height="18" aria-hidden="true"><path class="trace ${qui} fixe" d="M0 9h44"/>${forme}</svg>`
      + `<b>${qui === 'vous' ? t.vous : t.leRobot}</b>${r === null ? '' : `<span>${t.parPoint(r)}</span>`}</li>`;
  });

  const resume = attendues.map((p) => `${p.qui === 'vous' ? t.vous : t.leRobot} ${p.carte} : ${p.ecart} / ${p.attente.toFixed(1)} s`).join(' ; ');
  cadre.innerHTML = `<figcaption><ul class="legende">${legende.join('')}</ul></figcaption>`
    + `<svg class="graphique" viewBox="0 0 ${largeur} ${hauteur}" width="${largeur}" height="${hauteur}" role="img" aria-label="${t.feuille}. ${resume}">`
    + `<path class="fin" d="${fin.join('')}"/><path class="fort" d="${fort.join('')}"/>${chiffres.join('')}`
    + `<text class="axe" x="${x(maxX)}" y="${hauteur - 8}" text-anchor="end">${t.axeX}</text>`
    + `<text class="axe fond" x="${g + 8}" y="${h + 15}">${t.axeY}</text>`
    + `${traces.join('')}${points.join('')}${etiquette}</svg>${traces.every(Boolean) ? `<p class="lecture">${t.lecture}</p>` : ''}`;
}

/** La nuit heure par heure : une flamme par manche tenue, une encoche par faute. */
export function dessinerNuit(heures: readonly HeureDeNuit[], perdue: boolean, t: Textes): string {
  const derniere = heures.filter((h) => h.jouee).length;
  return `<ol class="nuit">${heures.map((h) => {
    const eteinte = !h.jouee || (perdue && h.manche === derniere);
    const detail = h.jouee ? t.heure(h.manche, h.fautes, eteinte) : t.heureVide(h.manche);
    return `<li class="${h.jouee ? 'jouee' : ''}" aria-label="${detail}" title="${detail}"><svg viewBox="0 0 16 22" class="${eteinte ? 'eteinte' : ''}" aria-hidden="true"><path d="M8 1c4 5 6 8 6 12a6 6 0 0 1-12 0c0-4 2-7 6-12z"/></svg>`
      + `<i aria-hidden="true">${'<b></b>'.repeat(h.fautes)}</i><span aria-hidden="true">${t.heureCourte(h.manche)}</span></li>`;
  }).join('')}</ol>`;
}
