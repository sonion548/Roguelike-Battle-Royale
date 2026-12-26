#!/bin/bash
# Runs the server with the limits of a free hosting plan and plays a match against it (needs root and cgroup v1).
#   tools/bench/small-host.sh <port> <label> <cpu cores, 0 = no limit> <seconds>      e.g. 4401 now 0.2 40
cd "$(dirname "$0")/../.." || exit 1
D=$(mktemp -d); G=arena_$1; CG=/sys/fs/cgroup; mkdir -p $CG/cpu/$G $CG/memory/$G $CG/cpuacct/$G
[ "$3" = 0 ] || { echo 100000 > $CG/cpu/$G/cpu.cfs_period_us; awk "BEGIN{print int($3*100000)}" > $CG/cpu/$G/cpu.cfs_quota_us; }
echo $((512*1024*1024)) > $CG/memory/$G/memory.limit_in_bytes; echo 0 > $CG/cpuacct/$G/cpuacct.usage
bash -c "for c in cpu memory cpuacct; do echo \$\$ > $CG/\$c/$G/cgroup.procs; done; exec env PORT=$1 NODE_ENV=production ALLOW_FILE_STORE=1 DATA_FILE=$D/db.json MAX_MATCHES=2 node server/index.js" > "$D/server.log" 2>&1 &
S=$!; timeout $(( $4 + 30 )) node tools/bench/load.mjs $1 "$2" $4
echo "$2 cpu used $(awk "BEGIN{printf \"%.1f\", $(cat $CG/cpuacct/$G/cpuacct.usage)/1e9}") s, peak memory $(( $(cat $CG/memory/$G/memory.max_usage_in_bytes)/1048576 )) MB, server log $D/server.log"
kill $S; wait $S 2>/dev/null; rmdir $CG/cpu/$G $CG/memory/$G $CG/cpuacct/$G 2>/dev/null; true
