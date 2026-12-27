#!/bin/bash
# Quand la version française est finie, calcule l'hébreu : ./suite_he.sh /root/ville/f /root/ville/h  (les images sans aucun texte sont reprises telles quelles)
cd "$(dirname "$0")"; until [ -f "$1.fini" ]; do sleep 15; done; mkdir -p "$2"
for i in $(seq 105 130) $(seq 1460 1619); do f=$(printf %04d.jpg $i); [ -f "$2/$f" ] || cp "$1/$f" "$2/$f"; done
LANGUE=he ./rendu_ville.sh "$2"
