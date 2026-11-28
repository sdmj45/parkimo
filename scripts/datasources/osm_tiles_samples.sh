#!/bin/bash
cd /tmp/claude-0/-home-user/77db04b7-0bfe-5422-8dba-23fe31df57d7/scratchpad/data/osm2
for z in "creteil 48.7795 2.4640" "velizy 48.7810 2.2180" "ladefense 48.8920 2.2370"; do set -- $z
 for x in -1 0 1; do for y in -1 0 1; do
  w=$(python3 -c "print(round($3+$x*0.005-0.0025,4))"); e=$(python3 -c "print(round($3+$x*0.005+0.0025,4))")
  s=$(python3 -c "print(round($2+$y*0.004-0.002,4))"); n=$(python3 -c "print(round($2+$y*0.004+0.002,4))")
  f=${1}_${x}_${y}.xml
  for i in 1 2 3 4 5 6; do c=$(curl -s -m 90 --compressed -o $f -w '%{http_code}' "https://www.openstreetmap.org/api/0.6/map?bbox=$w,$s,$e,$n"); [ "$c" = 200 ] && break; sleep 3; done
  echo "$f $c"; sleep 1
 done; done
done
