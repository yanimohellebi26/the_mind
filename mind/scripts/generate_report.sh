#!/bin/bash
# Rapport de fin de session, à partir de data/stats.txt écrit par le serveur :
#   - data/stats.tex et data/resume.tex : tableau et résumé LaTeX ;
#   - data/*.png : graphiques gnuplot (si gnuplot est installé) ;
#   - data/rapport.pdf : data/rapport.tex compilé (si pdflatex est installé).
# Le serveur le lance en fin de session ; on peut aussi le relancer à la main.
set -eu

DATA_DIR="$(cd "$(dirname "$0")/../data" && pwd)"
cd "$DATA_DIR"

if [ ! -f stats.txt ]; then
    echo "generate_report.sh : $DATA_DIR/stats.txt introuvable" >&2
    exit 1
fi

# Lignes par partie de stats.txt : « partie manches_reussies carte_en_cause temps_cumule ».
grep -E '^[0-9]' stats.txt > parties.dat || true
manches=$(awk -F'\t' '$1 == "Total" { print $2 }' stats.txt)
perdues=$(awk -F'\t' '$1 == "Total" { print $3 }' stats.txt)
moyen=$(awk -F'\t' '$1 ~ /^Temps/ { print $4 }' stats.txt)

awk 'BEGIN {
    print "\\begin{tabular}{|c|c|c|c|}"
    print "\\hline"
    print "Partie & Manches réussies & Carte en cause & Temps de réaction cumulé (s) \\\\ \\hline"
}
{ printf "%s & %s & %s & %s \\\\ \\hline\n", $1, $2, ($3 == 0 ? "--" : $3), $4 }
END { print "\\end{tabular}" }' parties.dat > stats.tex

cat > resume.tex <<EOF
\\begin{itemize}
\\item Manches réussies, toutes parties confondues : ${manches}
\\item Parties perdues sur une carte posée trop tôt : ${perdues}
\\item Temps de réaction moyen par carte : ${moyen} s
\\end{itemize}
EOF

if command -v gnuplot > /dev/null; then
    gnuplot <<'EOF'
set terminal png size 800,600
set style data histograms
set style fill solid
set boxwidth 0.6
set key off
set xlabel 'Partie'

set output 'manches_reussies.png'
set title 'Manches réussies par partie'
set ylabel 'Manches réussies'
set yrange [0:5.5]
plot 'parties.dat' using 2:xtic(1)

set output 'valeur_echec.png'
set title "Carte posée trop tôt (0 : partie gagnée)"
set ylabel 'Valeur de la carte'
set yrange [0:55]
plot 'parties.dat' using 3:xtic(1)

set output 'temps_reaction.png'
set title 'Temps de réaction cumulé par partie'
set ylabel 'Secondes'
set yrange [0:*]
plot 'parties.dat' using 4:xtic(1)
EOF
else
    echo "generate_report.sh : gnuplot introuvable, graphiques non régénérés" >&2
fi

if ! command -v pdflatex > /dev/null; then
    echo "generate_report.sh : pdflatex introuvable, rapport PDF non généré" >&2
    exit 1
fi
# -interaction=nonstopmode : en cas d'erreur, pdflatex s'arrête au lieu
# d'attendre une réponse au clavier (et de bloquer le serveur).
if pdflatex -interaction=nonstopmode -halt-on-error rapport.tex > /dev/null; then
    echo "Rapport généré : $DATA_DIR/rapport.pdf"
else
    echo "generate_report.sh : échec de pdflatex, voir $DATA_DIR/rapport.log" >&2
    exit 1
fi
