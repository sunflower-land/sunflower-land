#!/bin/sh
# Joins the Observatory sounds into observatory.m4a, timed to
# mom_observatory_animation.webp (26.05s): the lens at 0s, the zoom at 3.5s
# and the music from 7s, when the logo appears.
# Usage: SG3_ASSETS=<images repo>/assets/sfx/clay-farm scripts/sound/mix-observatory.sh
set -e
cd "${SG3_ASSETS:?set SG3_ASSETS to the folder sg3 ships to}"
ffmpeg -y -loglevel error -i observatory_lens.m4a -i observatory_zoom.m4a -i observatory_stars.m4a -filter_complex "
[0]volume=0.6[a];[1]volume=0.6,adelay=3500[b];[2]adelay=7000[c];
[a][b][c]amix=inputs=3:normalize=0,apad,atrim=0:26.05[out]" -map "[out]" -ac 1 -c:a aac -b:a 160k -movflags +faststart observatory.m4a
