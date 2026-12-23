# ZN Daemon Watchdog

KernelSU 模块：守护 Zygisk Next 的 zn-daemon，缺席时自动拉起。

## 作用

解决临时 Root（晚加载）环境下，管理器软重启后 zn-daemon 被停掉且不会自动恢复、导致 Zygisk/LSPosed 注入失效、应用打不开的问题。

- 开机 service 阶段常驻后台，每 10 秒执行 `zygiskd status` 检测
- daemon 缺席时自动执行 `zygiskd daemon` 拉起（实测可成功启动的命令）
- 单实例保护：软重启重跑 service.sh 时，新实例发现旧守护存活自动退出，不叠加
- 连续失败 10 次冷却 5 分钟，日志 `watchdog.log` 超 256KB 自动轮转

## 使用

KernelSU 管理器刷入 ZIP，打开模块开关，软重启后等待约 15 秒验证 Zygisk Next status 恢复。

## 背景

2026-12-23 故障调查结论：zn-daemon 静默消失后无任何自动复活机制（打开管理器、进 WebUI 页面、点刷新均不触发；service-stage 手动执行无法拉起；只有手动 `zygiskd daemon` 能拉起）。本模块补上缺失的自动恢复。
