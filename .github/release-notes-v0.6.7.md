# ApkStart v0.6.7

> 一句话：**合入 5 个社区 PR 做安全与稳定性加固，并修掉安装降级失败、F11 后窗口被藏、虚拟化误报、Magisk 指引误导等一批真实反馈。**

---

## 一、合入的社区贡献（5 个 PR）

这版把社区提的几个独立修复并进来了，都带回归测试：

- **shell:open 只放行 http(s)**（#188）：渲染层传来的链接此前不经校验直接交给 `shell.openExternal`，与同文件里导航/新窗口的规则不一致。现在主进程侧只放行 `http` / `https`，其余协议一律拒绝。
- **zip 解压加上限**（#189）：声明大小来自压缩包本身、不可信，伪造小声明 + 高压缩比条目能在解析 APK 时把主进程内存吃光。同步解压限制为「声明 + 1MB」，并核对实际解出长度；两条流式解压路径也加了字节守卫。
- **退出时不重开开机隐藏窗，计时改用单调时钟**（#161）：`_bootHideStart` 此前在进程启动时就赋了 `Environment.TickCount`，于是退出 / park 阶段仍处在「开机隐藏 20 秒窗口」内，会把用户这段时间新开的 Windows Terminal 当成自己的控制台藏掉；同时 `TickCount` 是 32 位、会回绕。现在只有真正收到 `boothide` 才开启隐藏窗口，并统一换成单调毫秒时钟 `TickMs()`。
- **嵌入窗口找不到已嵌入画面**（#171）：崩溃重试 / 补嵌时 `FindEmulator` 看不到作为宿主子窗口的画面窗口，`_emu` 归零后再也嵌不回去，表现为一直 `attach failed (embed): emu=0` 的空窗口，只能手动 `adb emu kill` 重启。现在 `FindEmbeddedEmulator` 会在自己的窗口里找画面窗口，`park` 也能识别失效句柄；`main.js` 在补嵌仍失败时重启运行时重建画面窗口（2 分钟最多一次）。
- **发布资产附构建来源证明**（#198，对应 issue #197）：Release 上传的便携版、增量资产、完整版与运行时整包都附 SLSA 构建来源证明，可用 `gh attestation verify` 校验；证明步骤失败只告警，不阻塞后续构建与 Gitee 同步。

> 语言类 PR（#184/#187/#190/#191/#192/#193/#194/#178/#179/#150 等）暂未合入：它们基于旧版词典（1010 条），而当前词典已扩到 1422 条且为四语种体系，直接合会大面积丢词。后续单独做一轮 i18n 对齐。

## 二、新一轮 debug 修复

### 1. 覆盖安装旧版一直报 `INSTALL_FAILED_VERSION_DOWNGRADE`（#166）

- 设备上已有更高版本时，`adb install -r` 必然失败。现在 `install()` 的全部参数组合与多分包安装都带 `-d`（允许降级），失败再按原逻辑兜底报错。
- 手册 6.2 对应行已更新：0.6.7 起自动带 `-d` 重试；仍失败请先卸载旧版或安装更高版本。

### 2. F11 / 独立窗口模式下窗口被 `fit` 藏掉（#196）

- 独立窗口模式下 `Fit()` 与 `fit` 命令仍会把模拟器窗口重新摆位/隐藏，导致「按 F11 后画面没了」。现在 `agent.ps1` 的 `Fit()` 与 `fit` 分支在独立模式下直接返回，`appwin.js` 的 `fitNow()` 也同步跳过。
- `show` / `layout` 改用 `FindEmulatorAnywhere()`，嵌入、弹出两种形态都能找回窗口。

### 3. 虚拟化检测误报「无法确认是否开启」（#181 / #173）

- 部分主板 WMI 读不到固件虚拟化字段（`vtFirmware` 为空），但实际 WHPX / AEHD 已可用。以前一律给 `vt-unknown` 警告；现在只要实测加速可用（`accelOk`）就直接判定 `vt-ok` 且等级为 good，不再吓用户。

### 4. 窗口代理安全加固（#186）

- WinAgent 每次启动生成随机 16 字节 token，Node 侧每次调用都带 `token`，`agent.ps1` 逐条校验，不匹配直接回 `unauthorized`。避免本机其他进程直接向本地端口发命令控制模拟器窗口。
- 修复调用超时 / 写入失败时 `pending` 表项不清理导致的内存泄漏。

### 5. 文档与指引更新（#200 / #170 / #196 商店版）

- 手册新增 **2.3 卸载与彻底清理**：安装版、商店版、便携版三种卸载方式，以及数据目录、AVD、恢复用的残留路径清理。
- 手册 6.8 增加商店版手动绕过只读目录的步骤（把 `resources\runtime` 复制到 `C:\ApkRuntime` 并改 `runtime.dir`）。
- 手册 6.13 Magisk 章节重写：明确警告 emulator 的 ramdisk 是裸 cpio 而非 boot image，Magisk App 会报 `Unable to unpack boot image`；套壳后的 xz 载荷也解不出来。步骤改为「先准备可启动的修补 ramdisk」，并注明一键修补仍在评估中。
- 内置中英文手册与 `docs/ApkStart-用户手册.html` 同步重新生成。

> 其余 issue（#196 商店版 0xC0000135 进一步排查、#175 QEMU 0xC0000409、#174 微信闪退、#136 Gitee 无附件、#199 安装卡死）原因尚不明确或依赖特定机型/镜像，本版未做未经证实的改动，继续跟踪。

---

## 验证

- `npm test` 全部通过：auto-test **149/149**、issue-hardening-test **24/24**（新增 zip 上限、shell:open、agent token/pending、F11、install `-d`、release.yml attestation 回归）、preflight-test **37/37**（新增 accelOk 覆盖）、manual-test **27/27**；i18n 四语种 1422 条一致。
- Python 生成的手册 HTML 与中英文内置手册版本号统一到 0.6.7。

## 升级建议

- 商店版用户：直接从 Microsoft Store 更新；若此前因只读目录报 `0xC0000135`，升级后按手册 6.8 手动指定可写运行时目录。
- 便携版用户：从 Release 下载完整包或增量更新；本版 Release 资产附带构建来源证明，可用 `gh attestation verify <文件> -R RoutineMiku/apkstart` 校验。
