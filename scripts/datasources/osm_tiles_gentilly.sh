#!/bin/bash
cd /tmp/claude-0/-home-user/77db04b7-0bfe-5422-8dba-23fe31df57d7/scratchpad/data/osm
for x in 0 1 2 3 4; do for y in 0 1 2 3; do
 w=$(python3 -c "print(round(2.335+$x*0.006,4))"); e=$(python3 -c "print(round(2.335+($x+1)*0.006,4))")
 s=$(python3 -c "print(round(48.800+$y*0.0055,4))"); n=$(python3 -c "print(round(48.800+($y+1)*0.0055,4))")
 f=t_${x}_${y}.xml
 [ -s $f ] && continue
 for i in 1 2 3 4 5 6; do
  c=$(curl -s -m 90 --compressed -o $f -w '%{http_code}' "https://www.openstreetmap.org/api/0.6/map?bbox=$w,$s,$e,$n")
  [ "$c" = 200 ] && break; sleep 3; rm -f $f
 done
 echo "$f $c"; sleep 1
done; done
