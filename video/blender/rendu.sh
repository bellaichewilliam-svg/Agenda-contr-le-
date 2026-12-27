#!/bin/bash
# Rendu complet : ./rendu.sh dossier_images  (reprend là où il s'est arrêté)
cd "$(dirname "$0")"; PY=${PY:-/root/blend/bin/python}; export SPP=${SPP:-10}
reste() { python3 -c "import os,sys;print(','.join(str(i) for i in range($2) if not os.path.exists(f'$1/{i:04d}.jpg')))"; }
for q in parfum:55 canette:55 bague:56; do n=${q%:*}; k=${q#*:}; r=$(reste "$1/$n" $k); [ -n "$r" ] && $PY produits.py $n "$1/$n" $k "$r" 540; done
r=$(reste "$1/appart" 280); [ -n "$r" ] && $PY appart.py "$1/appart" 280 112 "$r" 720
echo FINI
