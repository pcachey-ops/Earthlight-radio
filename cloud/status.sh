#!/usr/bin/env bash
# Show every Earthlight station: running or not, CPU, memory, recent log lines.
echo "== stations"
systemctl list-units 'earthlight@*' --all --no-legend --plain | awk '{printf "  %-28s %s %s\n",$1,$3,$4}'
echo
echo "== whole server"
uptime
free -h | awk 'NR<=2'
echo
echo "== CPU by program (100% = one full core)"
ps -u earthlight -o pcpu=,rss=,comm= --sort=-pcpu | awk '{c[$3]+=$1; m[$3]+=$2} END {for (k in c) printf "  %-16s %6.0f%% CPU  %6.0f MB\n", k, c[k], m[k]/1024}' | sort -k2 -nr
echo
for u in $(systemctl list-units 'earthlight@*' --no-legend --plain | awk '{print $1}'); do
  echo "== $u (last lines)"; journalctl -u "$u" -n 5 --no-pager -o cat | sed 's/^/  /'
done
echo
echo "== content pipeline"; earthlight-content status 2>/dev/null | sed 's/^/  /'
df -h /var/lib/earthlight | awk 'NR==2{print "  disk: "$4" free of "$2}'
echo
echo "ffmpeg 'speed=1.00x' means it keeps up. Below 1.00x for long = the server is too small for this many stations."
