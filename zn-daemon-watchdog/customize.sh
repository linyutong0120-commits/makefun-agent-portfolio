#!/system/bin/sh
ui_print "- ZN Daemon Watchdog 1.1"
ui_print "- daemon 缺席时自动拉起，软重启后自动恢复"
ui_print "- 单实例保护：软重启重复执行也不会叠加多个守护"
set_perm_recursive "$MODPATH" 0 0 0755 0644
set_perm "$MODPATH/service.sh" 0 0 0755
