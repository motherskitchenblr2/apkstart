# ApkStart 

[Interface translations / Traduções da interface](docs/I18N.md) · 简体中文 / English / Português (Brasil) / Русский / Tiếng Việt / Español / 日本語 / 한국어

<p align="center"><img src="docs/images/logo.png" alt="ApkStart Logo" width="160" /></p>

[![CI](https://github.com/RoutineMiku/apkstart/actions/workflows/ci.yml/badge.svg)](https://github.com/RoutineMiku/apkstart/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/RoutineMiku/apkstart?include_prereleases&sort=semver)](https://github.com/RoutineMiku/apkstart/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-Windows%2010%22x64-0078D6.svg)](#)

**Android application runner on Windows — allows Android apps to be installed and used just like native Windows software.**

> **English UI**: Settings → **Interface Language** → **English**. The UI switches immediately; the built-in manual is still Chinese-only for now.

Note: This project is an early-stage version created by the author for personal amusement. All modifications are written during the author's off-work and leisure hours. It is open source, free, without ads, and currently not very refined. No promotional campaigns have been run.

- 🖱️ **Double-click .apk to Install**: After registering the .apk file association, double-click any APK in File Explorer to automatically parse → install → create a desktop shortcut, with no need to open any emulator interface throughout the process.
- 🧩 **One Desktop Icon Per App**: Icons are extracted offline from inside the APK and converted into multi-size ICOs. Double-clicking the desktop icon directly launches the application, matching the experience of opening a native Windows program.
- 🖥️ **App is Just a Window**: Starts in **windowed** mode at runtime (under headless mode, Android doesn't output VSYNC, so the app process is alive but screen is blank). ApkStart retitles this window, sets the real app icon, and positions it according to portrait/landscape aspect ratios, making it feel like an independent app window; **Full Screen** fills screen height and centers, while **Windowed Mode** can be freely dragged, resized, and remembers dimensions per app.
- 🔍 **Searchable by Windows**: Creates both Desktop and Start Menu (`Programs\ApkStart\`) shortcuts after installation. Search by app name in the Start Menu to open directly, with taskbar items grouped per app.
- 📁 **Data Interoperability**: `%USERPROFILE%\ApkStartShared` ↔ `/sdcard/Download` automatically synchronizes bi-directionally continuously. Files downloaded in Android apps appear directly on the local machine.
- 🧹 **Ultra Lightweight**: The shell itself has zero third-party dependencies (even ZIP / PNG / ICO / AXML parsing are implemented from scratch). It launches on demand at runtime and recycles when idle; it can also completely reuse an existing Android runtime on your machine for zero extra overhead.

![Main Interface](docs/images/app.png)

```
┌──────────────────────────────────────────────────────────┐
│  Desktop Icon (Real App Icon .lnk)                        │
│              │ Double-click                              │
│              ▼                                           │
│  ApkStart.exe --launch <PackageName>                      │
│              │ Runtime not started? → Auto-launch (Android Emulator + API34) │
│              ▼                                           │
│  Launch via system-parsed LAUNCHER entry point (Not main Activity in APK) │
│              │                                           │
│              ▼                                           │
│  Emulator Window = App Window (Retitle, change icon, portrait ratio, full screen center) │
└──────────────────────────────────────────────────────────┘
```

## Ready-to-Use Downloads (No Compilation Needed)

Both mirrors have identical content; Gitee is recommended for mainland China:

- GitHub: [github.com/RoutineMiku/apkstart/releases](https://github.com/RoutineMiku/apkstart/releases)
- Gitee: [gitee.com/daily-miku/apkstart/releases](https://gitee.com/daily-miku/apkstart/releases) (Direct connection in China is much faster)

Installer packages (Three types, content and version numbers are identical):

| Type | File Name | When to Choose |
|---|---|---|
| Store Version | `ApkStart_<4-part version>_x64.msix` | Install from Microsoft Store. Built-in complete runtime, no network required after installation; auto-updates managed by Store. |
| Full Portable | `ApkStart-v*-full.zip` (approx. 450 MiB, ~1.3 GB uncompressed) | **No setup or download waiting**: Extract and use immediately; runtime (emulator + system image) included. |
| Installer | `ApkStart-v*-Setup.exe` (approx. 1.3 GB) | Standard setup with Desktop / Start Menu shortcuts and uninstaller. |
| Lightweight Portable | `ApkStart-v*-win64-portable.zip` (96 MiB, ~227 MB uncompressed) | For quick trial; downloads runtime from network on first launch. |

> All forms of `ApkStart.exe` include **brand icon + version metadata** (FileDescription = `ApkStart Android App Runner`,
> CompanyName = `RoutineMiku`, version synchronized with `package.json`), no longer using Electron's default icon and `33.x` version number.
> When building from source yourself: `npm run pack` (lightweight) / `npm run pack:full` (full) / `npm run build:msix` (store package).

### How Full-Screen Aspect Ratio Filling Works

The emulator's **physical panel orientation** (`hw.lcd.width/height`) defines the actual display shape. When panel orientation and the app's declared
`screenOrientation` mismatch, Android only provides letterboxed narrow strips in the center with black borders on the sides. Resizing windows,
changing `wm size`, or modifying letterbox styles cannot fix this (tried item by item, see comments in `src/core/apk.js`).

Therefore, ApkStart **parses `AndroidManifest.xml` offline during APK installation**, detecting whether the app is natively landscape or portrait
(weighted by launcher Activity; for full `sensor` / `fullSensor`, it queries Android again on first run), and stores it in
`apps.json` to select panel at startup:

- Portrait apps (e.g. Hongguo Short Dramas) → Portrait panel 720×1280, upright, filled, density 190 (sw606dp) providing tablet layout;
- Landscape apps (e.g. Modu) → Landscape panel 1280×720, upright, filled.

The runtime restarts only when switching between panel orientations (approx. 40s, indicated in title bar),
subsequent apps in the same orientation load instantly. The title bar rotation button **remembers** orientation per app (other apps unaffected),
and Settings → App Window → Screen Orientation allows setting "Force Landscape / Force Portrait".

Layout is determined by "logical density": 720 width at 190dpi equals **606dp**, crossing Android's 600dp tablet breakpoint,
enabling two-column episode lists and dual-pane settings pages (default system image 320dpi provides only 360dp, phone layout).
This is the "Tablet Layout" toggle in settings, enabled by default; disabling reverts to phone layout.

### Online Updates (Auto-Selects Faster Source)

Settings → **Software Updates** → "Check for Updates", or right-click system tray → "Check for Updates". When a new version is found, click "Update Now".

- Installer version downloads `ApkStart-v*-Setup.exe` for silent installation;
- Portable version downloads `ApkStart-v*-win64-portable.zip`, extracting and overwriting the **Program Directory** — runtime directory (`%APPDATA%\apkstart\runtime`), installed apps, and snapshots reside outside the program folder so updates lose no data;
- Replacement is handled by an independent PowerShell script (wait for main process exit → overwrite → restart), with **no "Please manually close program" prompts** or leftover emulator windows on the desktop.

The update pipeline does not hardcode GitHub, but **benchmarks and selects dynamically on each check**:

1. Queries latest versions from GitHub and Gitee simultaneously, taking the higher version number (timeout or blocking on one source doesn't affect the other);
2. Lists direct origin / Gitee assets / mirror prefixes as candidates, testing download speed with a real 256KB sample per URL,
   measuring throughput only after receiving the first byte (handshake time excluded to avoid penalizing high-latency high-bandwidth mirrors);
3. Sorts by measured speed, using the fastest link for multi-threaded chunked downloads, automatically falling back on failure.

The "Download & Update Sources" setting can force using a specific source (for enterprise networks allowing only one domain),
or disable public acceleration mirrors, or use a custom mirror prefix. Gitee attachments have a 100MB per-file limit;
the portable zip compressed via 7-Zip deflate (`-mx=9`) is **95.0MB**, making Gitee downloads a
single archive ready to extract (eliminating legacy split `.part1/.part2` archives).
Package sizes across the two sources may differ slightly; the client downloads exclusively from the single fastest source without mixing.

Both repositories are public; Gitee release lists can be read anonymously without requiring any token.
(A read-only token is only needed in Settings if Gitee rate limiting returns 403/429 to increase quota.)


**Default Out-of-the-Box Behavior** (No configuration needed):

- Auto-starts at boot, resides in system tray; double-click desktop icon to directly enter app.
- Automatically creates both **Desktop + Start Menu** shortcuts upon installing an APK; searchable in Windows search. Missing shortcuts from legacy versions are repaired on startup.
- App window is natively rendered (not screen casting): **Full Screen** fills screen height and centers while maintaining phone aspect ratio; **Windowed Mode** maintains vertical layout, allows free dragging and scaling, and remembers size per app. Toggle anytime with `F11` or right-clicking tray icon.
- Automatically grants requested runtime permissions post-install without hanging on system popups; app crashes auto-retry and reset app data if necessary before re-launching.
- **Direct Network Usage via Host**: Android side uses QEMU user-mode NAT reusing the host's physical network card, **without creating any virtual network cards or switches on Windows** (no drivers needed, no extra adapters). No extra network setup required.

## Settings Page: Categorized and Searchable

With growing settings options, starting from v0.6.0 the settings page is divided into eight categories with a left navigation sidebar:

| Category | Contents |
|---|---|
| General & Setup | Runtime & Environment, One-click setup, Boot autostart, Disk usage & cleanup |
| Display & Window | Display mode, Auto full screen, Screen orientation, Auto-rotation, Tablet layout, Window hosting, Android system settings |
| Controls & Input | Mouse key bindings, Keyboard mapping (Gamepads) |
| Performance & Resources | Resource policies, Image quality, Data partitions, System language, Chinese IME, Snapshots, Warmup on boot, Advanced parameters |
| Network & Downloads | Update & Download sources, Public acceleration mirrors, Download threads |
| Troubleshooting & Repair | Crash inspection, Auto-check, Log export, One-click repair, Snapshot cleanup, Smart diagnostics |
| Integration & Files | Desktop & Apps, File sharing, System integration |
| Updates & About | Software updates, About |

A search box at the top allows searching keywords like "Landscape", "Memory", "Proxy", displaying matching items **across categories**
without missing results. The last visited category is remembered for your next visit.

## Automated Checks (Auto Debug)

Settings → **Diagnostics & Repair** → "Auto Check · Smart Diagnostics". Periodically scans the machine in the background and lists issues by category:

- **Runtime**: Real cause of last launch failure, boot hang, stale lock files, orphan emulator processes, empty snapshot shells, missing hardware acceleration
- **Device Connection**: adb unauthorized (unconfirmed "Allow USB debugging" prompt), offline status, runtime running but device unseen by adb
- **Storage**: Disk space, mismatch between data partition config and actual size (overlay blocking expansion), non-writable shared directory
- **Settings**: Screen orientation policy conflicts with physical panel, auto full screen in separate window not working
- **Network / Logs**: Android network disconnected, download sources unreachable, errors in recent logs

Every issue supports one-click resolution (restart runtime, clear locks/orphan processes, invalidate snapshots, clean disk, reset Android network...).
Automatically re-checks after repair.

Two principles: **Only test probable issues** (reports "unknown" if status unavailable, never false alarm),
**Notify only once when a new issue arises** (no repeated alerts for existing issues; silent logging on recovery).
Runs every 10 minutes by default, configurable or togglable on the same page.

## Building from Source

```powershell
# 1. Install dependencies (including Electron runtime)
npm install

# 2. Launch and complete runtime deployment (one-time download of adb / Android Emulator / system image)
npm start

# 3. (Optional) Register .apk double-click installation
npm run assoc:on

# 4. Package portable version (standalone, ready to distribute)
npm run pack
# Output: dist/ApkStart-win64-portable/ApkStart.exe

# 5. Compress to zip for release (must use this script; do not use Compress-Archive as it adds 5MB and exceeds Gitee limits)
node build/zip.js dist/ApkStart-win64-portable ApkStart-win64-portable.zip
```

### Single-File EXE (Built-in Complete Runtime, Offline Post-Install)

If you want a single standalone EXE that runs immediately on double-click without downloading, use this command:

```powershell
# Package engine/ into a redistributable runtime (system.img compressed with xz/LZMA2 from 3.1GB to ~1.1GB;
# trims unused emulator parts: arm64 QEMU, Vulkan backend, localization packs, qsn/diagnostic tools, VR assets)
npm run runtime

# Build into installer EXE (electron-builder nsis target, installs to user directory)
npm run build:exe
# Output: dist/release/ApkStart-<version>-Setup.exe
```

Size breakdown (measured): Electron ~180MB, trimmed emulator ~480MB, xz-compressed system image ~1.1GB,
final installer size ~1.32GB (~490MB smaller than gzip). The compression lower bound is determined by system.img
(the Android OS itself, protected by verity, preventing external trimming of GMS components).
Networking uses host NAT without creating virtual network cards, requiring no extra drivers.

First launch extracts the xz image to `%APPDATA%\apkstart\system-images` (~20s, one-time only),
reused directly on subsequent runs. AVDs and installed apps are stored in `%APPDATA%\apkstart\avd`,
persisting even if the portable version is extracted to temporary directories.

## Runtime Details: Fully Independent, No Third-Party Emulator Dependencies

ApkStart is a **self-contained** project. All runtime components are downloaded, verified, and managed internally (located in `%APPDATA%\apkstart\runtime`).
The lightweight version downloads the runtime bundle (`ApkStart-runtime-*.zip`) from **GitHub Releases**, falling back to official sources if unavailable:

| Component | Source | Size | Purpose |
|---|---|---|---|
| adb (platform-tools) | dl.google.com Official Source | ~8 MB | Install / launch Android apps |
| Android Emulator | dl.google.com Official Source (8 parallel threads) | ~440 MB | Runtime engine (built-in device models & GPU translation) |
| Android 14 Generic System Image (Google Play x86_64) | dl.google.com Official Source | Original ~3.1 GB (~1.1 GB after xz) | Universal base layer: runs x86 apps, ARM-only apps, and GMS. Image is the OS, no installation required |
| AEHD Driver (Optional) | dl.google.com Official Source | ~0.2 MB | Hardware acceleration (or use Windows WHPX) |

On first use, the "Runtime" page guides you through the setup (**One-Click Deployment**):
1. adb, runtime engine, and system image download automatically (10+ MB/s from official sources);
2. **Auto-boots** upon deployment completion; thereafter, double-clicking desktop icons launches apps seamlessly.

![Runtime Setup Guide](docs/images/setup.png)

**Device Compatibility (Automated Handling, No Intervention Needed)**

- Automatically falls back to software rendering without hardware acceleration; auto-retries startup up to 4 parameter sets ("Rendering Backend → Acceleration → Memory / Cold Boot").
- `-gpu` flag automatically selected based on engine version (`software` for 37.x, `swiftshader_indirect` for legacy), avoiding deprecated modes.
- Memory / CPU cores dynamically deduced from physical RAM (2-4 GB / 2-4 cores), data partition scaled from 16 GB to 4 GB; dynamic free port selection, Chinese paths converted to short 8.3 format, AVD locks auto-cleaned.
- Failure reasons are formatted clearly with repair suggestions; supports "Export Diagnostic Report" in settings.
- Large file downloads default to **8-thread chunking + resumable downloads**, falling back to single stream if Range headers unsupported.
- **Uses Isolated Built-in Runtime Only**: ApkStart does not detect, hook, or drive installed instances of MuMu / LDPlayer / BlueStacks / WSA;
  their presence, updates, or port changes do not affect ApkStart. "Switch Engine" options are removed from settings.
- **Host Inspection & Auto-Configuration**: Checks CPU virtualization (VT-x/SVM), Windows Hypervisor Platform,
  GPU & VRAM, RAM, and OS version post-install; auto-configurable settings (RAM / Cores / Quality / Backend) are written directly to settings,
  providing elevation buttons for admin tasks or BIOS instructions where needed. See [docs/preflight.md](docs/preflight.md).
- **Driver (Compatibility Patch) Extensions**: If startup parameters require tweaks (legacy GPU low GLES version, disabled hardware accel,
  driver crash on hardware render), JSON patches can specify matching machine signatures and parameter overrides.
  Import, enable, and export local templates in Settings. Patches modify whitelisted flags only, executing no code. See [docs/drivers.md](docs/drivers.md).

- **Read-Only Base Layer**: Single system-wide `system-images/` shared by all apps, eliminating redundant dual AOSP + compatibility images.
- **Thin Writable Layer**: Per-AVD overlay user data + named quickboot snapshots; saving RAM state to snapshot when last window closes for fast resume.
- **Idle Warmup (Default On)**: Boots Android environment in background (window hidden) when ApkStart launches so launching an app requires only `am start`; uses ~1 GB idle RAM, configurable in Settings.
- **Cold Boot Speedup**: Acceleration & engine version probe results cached to disk (invalidated by exe hash), skips unnecessary `wmic` process enumeration, adaptive probe interval (from 350ms), guest commands batched into single adb round-trip; saves 5-10s per boot.
- **Self-Generated /data Partition**: Official system image `userdata.img` is a 1 MB placeholder. Instead of recovery boot loops caused by missing SDK format steps, ApkStart generates a 4 KB block ext4 filesystem with `ENCRYPT` and `ext_attr` SELinux tags on first boot, resizing with `qemu-img` + `resize2fs`. Cold boot ~23s, snapshot boot ~10s.
- Snapshot Integrity Check: Interrupted snapshot shells (`snapshot.pb`) are detected and cleaned; supports both `ram.bin` (newer emulators) and `ram.img` (legacy) without corrupting saved 3 GB snapshots.
- **Complete Console Window Suppression**: Prevents qemu console windows (`conhost.exe`) via background window class/title suppression (`emulator` / `qemu` / `netsim`) running at 120ms intervals during startup.
- **Clean App-Only Interface**: Main emulator window (`Android Emulator - apkstart5554`) is kept hidden or embedded via `SetParent`. Closing app windows detaches and hides emulator window before destroying host, preventing visual artifacts.
- **On-Demand Downloads**: Downloads universal image only for ARM-only native library apps; `.apks` / `.xapk` split packages install via `install-multiple`.
- **Cleanable**: Non-x86_64 QEMU targets trimmed at build time (~400 MB); Settings allows cleaning old images, snapshots, locks, and legacy AVDs.

## Directory Structure

```
apkstart/
├── src/
│   ├── main.js              Main Process: Window / Tray / Single Instance / CLI Dispatch / IPC
│   ├── preload.js           Preload Bridge
│   ├── ui/                  Renderer Layer (Native HTML/CSS/JS, Frameworkless)
│   └── core/
│       ├── zip.js           Minimal ZIP Reader (On-demand extraction)
│       ├── axml.js          Android Binary XML Parser
│       ├── arsc.js          resource.arsc String Pool Parser (App Name / Icon Path Recovery)
│       ├── apk.js           APK Metadata: Package / Version / Launcher Activity / Icon / ABI
│       ├── png.js           Zero-dependency PNG Encoder + App Icon Drawing
│       ├── shortcut.js      Multi-size ICO Generation + .lnk Shortcuts
│       ├── assoc.js         .apk File Association (HKCU, Non-Admin)
│       ├── adb.js           adb Client (Install / Launch / Sync / Screenshot / ...)
│       ├── engine.js        Runtime Manager: Probing / Emulator Management / Idle Reclamation
│       ├── sharer.js        Host ↔ Android Shared Directory Bi-directional Sync
│       ├── installer.js     Installation Pipeline Orchestrator
│       └── store.js         App Manifest & Settings Persistence
├── engine/                  Runtime Component Download Cache (emulator / system-images / platform-tools)
├── tools/platform-tools/    Portable adb Location
├── test/                    Unit Tests + Electron Integration Tests + Smoke Screenshots
├── build/pack.js            Portable Package Build Script
└── scripts/assoc.js         .apk Association CLI Switches
```

## Command Line Interface (CLI)

```
ApkStart.exe                                          Open main interface
ApkStart.exe <path\to.apk>                            Install APK
ApkStart.exe --launch <PackageName>                  Directly launch app (used by desktop shortcuts)
```

## Testing

```powershell
npm test                                             # Pure Node unit tests + engine pipeline tests (offline)
npm run test:boot                                    # Real boot test: 61MB Alpine guest verifying QEMU params / disk creation / graceful shutdown
npm run selftest                                     # Runtime self-test: one-click verification of Install → Launch → Screenshot → Shared Dir post-setup
electron test/electron-integration.js                # ICO / Shortcut integration tests
electron . --smoke test\shot.png                     # Launch app and capture screenshot (UI smoke test)
```

`npm run selftest` is the post-installation acceptance test — checking adb connection,
Android version, freeform support, and bi-directional shared directory sync. Adding `--apk <some_app.apk>` runs
Install → Windowed Launch → Foreground Check → Screenshot.

## Design Trade-Offs (Honest Explanation)

- **Not a Hypervisor Built from Scratch**: Android kernel, GPU translation, and ART runtime require multi-year engineering effort. This project stands on the shoulders of AOSP/QEMU/adb, focusing development effort on native app-like experience — sharing architectural concepts with Tencent App Store PC Edition and Google Play Games PC.
- **Shared Directories via Synchronization, Not Mounting**: Without root on Windows, mounting NTFS directories inside Android is infeasible; sub-second bi-directional sync provides equivalent user experience.
- **ARM-Only Apps / ByteDance Ecosystem Apps**: Enabling "ARM Compatibility Mode" in Settings switches to **Android 14 (API 34) Google Play Image** (built-in updated `ndk_translation` layer), allowing ARM-only apps to install and run. **Verified: Hongguo Short Dramas (com.phoenix.read, arm64-v8a-only) installs, loads recommendations, and plays videos smoothly** — resolving legacy API 30 translation layer crashes (`DoBadTrampoline` SIGABRT) caused by custom signal handlers. Certain apps with deep anti-emulator checks (e.g., hardware sensors/cellular baseband checks) may remain restricted; ApkStart provides diagnostic explanations on failure.

| Running Hongguo Short Dramas in Compatibility Mode (Android 14 · AEHD Hardware Accel) |
|:---:|
| ![Hongguo Short Dramas Running in ApkStart Compatibility Mode](docs/images/compat-hongguo-playing.png) |

### What to Do If Prompted "Hardware Acceleration Not Enabled"

Android Emulators on Windows have two hardware acceleration backends:

| Mode | Description | Requires Admin | Reboot Required |
|---|---|---|---|
| **WHPX** | Built-in Windows feature "Windows Hypervisor Platform" | Enabling feature | Yes |
| **AEHD** | Google official kernel driver | Driver installation | No |

- **Installer / Portable**: Settings → Environment Inspection → Click **Fix** next to "Hardware Acceleration Not Enabled". Triggers UAC to enable WHPX automatically; if unsupported or declined, automatically falls back to installing the AEHD driver.
- **Microsoft Store (MSIX) Version**: Store apps **cannot elevate permissions directly**. Clicking "Fix" opens the "Turn Windows features on or off" dialog; check **"Windows Hypervisor Platform"**, click OK, and **reboot your PC** once.

Alternatively, run in Administrator PowerShell:

```powershell
dism /online /enable-feature /featurename:HypervisorPlatform /all /norestart
dism /online /enable-feature /featurename:VirtualMachinePlatform /all /norestart
```

> Note: Do not only enable "Virtual Machine Platform (VirtualMachinePlatform)" — that is for WSL2. The emulator requires
> **"Windows Hypervisor Platform (HypervisorPlatform)"**. Enabling only the former will still result in `emulator -accel-check` reporting unavailable.
>
> The emulator can run without acceleration (software rendering), but startup will take several minutes — this notification is informative,
> not a startup failure.

### What to Do If Desktop Icons Are Incorrect or Showing ApkStart Icon

Every Android app desktop shortcut should use its **own icon** (extracted from APK during install into
`%APPDATA%\apkstart\icons\<PackageName>.ico`). If it shows ApkStart's green play icon or a blank icon:

1. **Settings → System Integration → Rebuild Shortcuts** (Rewrites Desktop and Start Menu shortcuts based on current app manifest,
   repairing icons and taskbar AppUserModelIDs);
2. If issues persist, delete the shortcut, right-click app in ApkStart → Recreate Shortcut / Reinstall.

> Root Cause: Legacy versions set `.lnk` `IconLocation` paths pointing to ApkStart brand assets;
> Moving the portable directory breaks absolute `.lnk` paths. Rebuilding shortcuts fixes this.
>
> Note: Each app shortcut includes its own unique AppUserModelID,
> so **Pinning to Taskbar** uses the app's individual icon, not grouping under ApkStart.

### Why `adb devices` Does Not List the Android Device

ApkStart's adb service runs on **dedicated port 5044**, isolated from system default adb (5037) — ensuring Android Studio / scrcpy conflict-free operation without killing manual emulator instances.

To connect via command line:

```powershell
$env:ANDROID_ADB_SERVER_PORT = 5044
adb devices                                         # Will show emulator-5554
```

⚠️ **Do NOT** manually execute `adb connect` to port `5555`: Play system images trigger "Allow USB Debugging" prompts over active Android apps, appearing as app malfunction.

## About the Author

ApkStart is developed and maintained by **RoutineMiku**.

- GitHub: <https://github.com/RoutineMiku/apkstart>
- WeChat Official Account: Scan QR code to follow

<p align="center"><img src="docs/images/brand.png" alt="About Panel: QR code and project links" width="560" /></p>

<p align="center"><i>Powered by <b>RoutineMiku</b></i></p>

## Contributing

Issues and PRs are welcome. The shell maintains zero third-party dependencies; please run `npm test` before submitting. Details in [CONTRIBUTING.md](CONTRIBUTING.md).
