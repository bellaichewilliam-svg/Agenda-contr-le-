#!/bin/bash
# Rendu complet de la ville : ./rendu_ville.sh dossier  (deux processus, reprend là où il s'est arrêté)
cd "$(dirname "$0")"; PY=${PY:-/root/blend/bin/python}; export SPP=${SPP:-8} FILS=2; N=1620
for k in 0 1; do "$PY" ville.py "$1" "$(seq -s, $k 2 $((N-1)))" 720 > "$1.$k.log" 2>&1 & done; wait; echo FINI > "$1.fini"
