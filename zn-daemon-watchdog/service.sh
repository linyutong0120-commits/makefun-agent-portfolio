#!/system/bin/sh
MODDIR=${0%/*}
LOG="$MODDIR/watchdog.log"
PIDFILE="$MODDIR/watchdog.pid"
ZN=/data/adb/modules/zygisksu/bin/zygiskd
log(){ echo "$(date '+%F %T') $*" >> "$LOG"; }

# Single-instance guard: soft reboot re-runs service.sh while the old
# watchdog (a root process) may still be alive. Exit if it is.
if [ -f "$PIDFILE" ]; then
  oldpid=$(cat "$PIDFILE" 2>/dev/null)
  if [ -n "$oldpid" ] && [ "$oldpid" != "$$" ] && [ -r "/proc/$oldpid/cmdline" ]; then
    if tr '\0' ' ' < "/proc/$oldpid/cmdline" 2>/dev/null | grep -q "zn_watchdog"; then
      log "watchdog already running pid=$oldpid, this instance exits"
      exit 0
    fi
  fi
fi
echo $$ > "$PIDFILE"

rotate_log(){
  if [ -f "$LOG" ] && [ "$(wc -c < "$LOG" 2>/dev/null)" -gt 262144 ]; then
    mv "$LOG" "$LOG.old"
  fi
}
rotate_log
log "watchdog started pid=$$"
fails=0
while true; do
  if "$ZN" status >/dev/null 2>&1; then
    fails=0
  else
    fails=$((fails+1))
    log "daemon absent (check $fails), launching zygiskd daemon"
    "$ZN" daemon >>"$LOG" 2>&1
    sleep 5
    if "$ZN" status >/dev/null 2>&1; then
      log "daemon recovered"
      fails=0
    else
      log "daemon still absent after launch"
      if [ "$fails" -ge 10 ]; then
        log "too many failures, cooling down 300s"
        sleep 300
        fails=0
      fi
    fi
  fi
  rotate_log
  sleep 10
done
