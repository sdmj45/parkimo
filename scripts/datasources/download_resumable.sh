#!/bin/bash
cd /tmp/claude-0/-home-user/77db04b7-0bfe-5422-8dba-23fe31df57d7/scratchpad/data/dl
for i in $(seq 1 40); do
  curl -s -L -m 300 -C - -o irve_full.csv.part "$1" ; c=$?
  if [ $c -eq 0 ]; then mv irve_full.csv.part irve_full.csv; echo "OK $(stat -c%s irve_full.csv)"; exit 0; fi
  echo "try $i exit $c size $(stat -c%s irve_full.csv.part 2>/dev/null)"; sleep 2
done; echo FAIL
