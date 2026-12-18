'use strict';
/**
 * issue 反馈加固的纯 Node 测试（无需模拟器/网络/注册表）。
 *
 * 覆盖本轮从 GitHub issues 汇总后落实的 6 项：
 *  - #2 P0-1：APK 包名未校验 → 任意路径写入 / adb 命令注入
 *  - #2 P0-4：provision/updater 解压无 zip-slip 防护
 *  - #2 P1-1：_fetchText 超限后 Promise 永不 settle
 *  - #51：安装版一键卸载被误判成便携版（卸载器命名两处不一致）
 *  - #98：便携版更新下载后不重启 → 死循环（复制校验假阳性 + 载荷被删）
 *  - #140：退出/park 时重开开机隐藏窗口导致误藏用户 Windows Terminal
 *
 * 运行：node test/issue-hardening-test.js
 */
const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');
const zlib = require('zlib');

const { validPackageName, safeFilePart } = require('../src/core/pkgname');
const { resolveZipEntry, ZipArchive, ZipFile } = require('../src/core/zip');
const store = require('../src/core/store');
const { findUninstaller, Updater } = require('../src/core/updater');
const { Provisioner } = require('../src/core/provision');

let passed = 0;
let failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log(`  ✓ ${name}`); }
  catch (e) { failed++; console.error(`  ✗ ${name}\n    ${e.message}`); }
}
async function atest(name, fn) {
  try { await fn(); passed++; console.log(`  ✓ ${name}`); }
  catch (e) { failed++; console.error(`  ✗ ${name}\n    ${e.message}`); }
}

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'apkstart-hardening-'));

/** 构造单条目 ZIP；declared 可故意写错，用来模拟解压炸弹伪造中央目录大小 */
function buildZip(name, data, { method = 8, declared = null } = {}) {
  const raw = Buffer.isBuffer(data) ? data : Buffer.from(data);
  const comp = method === 8 ? zlib.deflateRawSync(raw) : raw;
  const nameBuf = Buffer.from(name);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(method, 8);
  local.writeUInt32LE(comp.length, 18);
  local.writeUInt32LE(declared == null ? raw.length : declared, 22);
  local.writeUInt16LE(nameBuf.length, 26);
  const cen = Buffer.alloc(46);
  cen.writeUInt32LE(0x02014b50, 0);
  cen.writeUInt16LE(20, 4);
  cen.writeUInt16LE(20, 6);
  cen.writeUInt16LE(method, 10);
  cen.writeUInt32LE(comp.length, 20);
  cen.writeUInt32LE(declared == null ? raw.length : declared, 24);
  cen.writeUInt16LE(nameBuf.length, 28);
  cen.writeUInt32LE(0, 42);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(46 + nameBuf.length, 12);
  eocd.writeUInt32LE(30 + nameBuf.length + comp.length, 16);
  return Buffer.concat([local, nameBuf, comp, cen, nameBuf, eocd]);
}

(async () => {
  console.log('\n[issue #2 P0-1 · 包名校验]');
  test('合法 Android 包名通过', () => {
    for (const p of ['com.github.tvbox.osc', 'com.tencent.mm', 'org.example.app_2']) {
      assert.equal(validPackageName(p), true, `${p} 应合法`);
    }
  });
  test('路径穿越 / 盘符 / shell 元字符 / 空格全部拒绝', () => {
    for (const p of ['../evil', 'com..x', '.com.x', 'com/x', 'com\\x', 'C:evil', 'a;rm -rf', 'a|b',
      'a b', 'a$(id)', 'a`id`', '', 'com.x.', '1com.x', 'com.x-y']) {
      assert.equal(validPackageName(p), false, `${JSON.stringify(p)} 应被拒绝`);
    }
  });
  test('非法包名改写成安全文件名', () => {
    const safe = safeFilePart('../evil');
    assert.ok(!safe.includes('/') && !safe.includes('\\') && !safe.includes('..'), `改写后必须无路径字符：${safe}`);
    assert.equal(safeFilePart('com.ok.pkg'), 'com.ok.pkg');
  });
  test('store 的图标/APK 路径无法逃出数据目录', () => {
    const icon = store.iconPath('../../Windows/System32/drivers/etc/hosts');
    const apk = store.apkPath('../../evil', '../../x');
    assert.ok(!icon.includes('..'), `图标路径不应含 ..：${icon}`);
    assert.ok(!apk.includes('..'), `APK 路径不应含 ..：${apk}`);
    assert.match(path.basename(apk), /\.apk$/);
  });

  console.log('\n[issue #2 P0-4 · zip-slip]');
  test('正常相对路径放行', () => {
    const root = path.join(TMP, 'zip-ok');
    assert.equal(resolveZipEntry(root, 'emulator/qemu.exe'), path.join(root, 'emulator', 'qemu.exe'));
    assert.equal(resolveZipEntry(root, 'a/b/c.txt'), path.join(root, 'a', 'b', 'c.txt'));
  });
  test('../ / 绝对路径 / 盘符 / 反斜杠穿越 / UNC 全部拒绝', () => {
    const root = path.join(TMP, 'zip-root');
    for (const n of ['../evil', 'a/../../evil', '/etc/passwd', 'C:\\Windows\\x', 'C:/Windows/x',
      'a\\..\\..\\evil', '\\\\server\\share\\x', 'a/../b']) {
      assert.equal(resolveZipEntry(root, n), null, `${JSON.stringify(n)} 应拒绝`);
    }
  });
  test('provision 与 updater 源码都接上了 zip-slip 守卫', () => {
    const prov = fs.readFileSync(path.join(__dirname, '..', 'src', 'core', 'provision.js'), 'utf8');
    const upd = fs.readFileSync(path.join(__dirname, '..', 'src', 'core', 'updater.js'), 'utf8');
    assert.ok(/resolveZipEntry\(/.test(prov), 'provision.extractZip 必须校验条目名');
    assert.ok(/resolveZipEntry\(/.test(upd), 'updater._extract 必须校验条目名');
  });

  console.log('\n[issue #2 P1-1 · _fetchText 不再挂死]');
  await atest('超上限时 Promise 能结算、不再永不 settle', async () => {
    const srv = http.createServer((_req, res) => {
      res.writeHead(200, { 'Content-Length': String(64 * 1024) });
      res.end(Buffer.alloc(64 * 1024, 0x61));
    });
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    const url = `http://127.0.0.1:${srv.address().port}/index.xml`;
    try {
      const p = new Provisioner({});
      const out = await Promise.race([
        p._fetchText(url, 1024),
        new Promise((_, rej) => setTimeout(() => rej(new Error('_fetchText 卡死未结算')), 5000)),
      ]);
      assert.equal(out, '', '超限内容必须丢弃，不能把半截当完整');
    } finally {
      srv.close();
    }
  });
  test('_fetchText 源码含一次性 settle 门闩与硬超时', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'core', 'provision.js'), 'utf8');
    assert.ok(/let done = false/.test(src) && /const finish = \(\) =>/.test(src), '必须有一次性结算门闩');
    assert.ok(/setTimeout/.test(src), '必须有硬超时兜底');
  });

  console.log('\n[issue #51 · 卸载器识别]');
  test('electron-builder 的 Uninstall X.exe 能被识别为安装版', () => {
    const dir = path.join(TMP, 'uninst-a');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'Uninstall ApkStart.exe'), 'x');
    assert.equal(findUninstaller(dir), 'Uninstall ApkStart.exe');
  });
  test('老式 uninstaller.exe 同样识别', () => {
    const dir = path.join(TMP, 'uninst-b');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'uninstaller.exe'), 'x');
    assert.equal(findUninstaller(dir), 'uninstaller.exe');
  });
  test('便携版（无卸载器）返回 null', () => {
    const dir = path.join(TMP, 'uninst-c');
    fs.mkdirSync(dir, { recursive: true });
    assert.equal(findUninstaller(dir), null);
  });

  console.log('\n[issue #98 · 更新不重启死循环]');
  await atest('已就绪的载荷可被找回续做，版本不符/缺 exe 则不可用', async () => {
    const dataDir = path.join(TMP, 'upd-resume');
    const exe = path.join(dataDir, 'ApkStart.exe');
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(exe, 'x');
    const u = new Updater({ currentVersion: '0.5.3', exePath: exe, isPackaged: true, dataDir });

    const payload = path.join(dataDir, 'update', '0.5.4', 'payload');
    fs.mkdirSync(payload, { recursive: true });
    fs.writeFileSync(path.join(payload, 'ApkStart.exe'), 'new');
    assert.equal(u.findResumableJob(), null, '没有就绪标记不应复用');
    u._markPayloadReady(payload, '0.5.4');
    const job = u.findResumableJob();
    assert.ok(job && job.version === '0.5.4', '应找回 0.5.4 的续做任务');

    // 版本比当前旧 → 不复用
    const cur = new Updater({ currentVersion: '0.5.4', exePath: exe, isPackaged: true, dataDir });
    assert.equal(cur.findResumableJob(), null, '不低于当前版本的载荷不能续做');
    // 标记版本不符 → 不复用
    fs.writeFileSync(u._readyFile(payload), JSON.stringify({ version: '0.5.2' }));
    assert.equal(u.findResumableJob(), null, '标记版本不符不能复用');
  });
  test('apply 脚本用字节数校验替换成功，且保留失败载荷、有双路径重启', () => {
    const dataDir = path.join(TMP, 'upd-apply');
    const exe = path.join(dataDir, 'ApkStart.exe');
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(exe, 'old');
    const u = new Updater({ currentVersion: '0.5.3', exePath: exe, isPackaged: true, dataDir });
    const payload = path.join(dataDir, 'update', '0.5.4', 'payload');
    fs.mkdirSync(payload, { recursive: true });
    fs.writeFileSync(path.join(payload, 'ApkStart.exe'), 'new-version-bytes');
    const script = u.apply({ mode: 'zip', payload, version: '0.5.4' }, { spawn: false });
    assert.ok(/\(Get-Item \$target\)\.Length -eq \$expected/.test(script), '必须按字节数验证新 exe');
    assert.ok(/keeping payload for next launch/.test(script), '复制失败必须保留载荷供续做');
    assert.ok(/Start-Process -FilePath/.test(script) && /cmd\.exe/.test(script), '重启必须有兜底路径');
  });

  console.log('\n[issue #140 · 退出时不误藏 Windows Terminal]');
  test('agent.ps1 保持 UTF-8 BOM，且 _bootHideStart 默认初始化为 0', () => {
    const ps1Path = path.join(__dirname, '..', 'src', 'core', 'win', 'agent.ps1');
    const raw = fs.readFileSync(ps1Path);
    assert.equal(raw[0], 0xef, 'agent.ps1 第 1 字节必须为 UTF-8 BOM (0xEF)');
    assert.equal(raw[1], 0xbb, 'agent.ps1 第 2 字节必须为 UTF-8 BOM (0xBB)');
    assert.equal(raw[2], 0xbf, 'agent.ps1 第 3 字节必须为 UTF-8 BOM (0xBF)');
    const ps1 = raw.toString('utf8');
    assert.match(ps1, /static long _bootHideStart = 0;/, '_bootHideStart 必须初始化为 0');
    assert.doesNotMatch(ps1, /static long _bootHideStart = Environment\.TickCount;/,
      '不能在启动时直接用 TickCount 开启 bootHide');
  });
  test('park 分支清零 _bootHideStart，不重开开机隐藏时间窗', () => {
    const ps1 = fs.readFileSync(path.join(__dirname, '..', 'src', 'core', 'win', 'agent.ps1'), 'utf8');
    const start = ps1.indexOf('else if (cmd == "park")');
    assert.ok(start >= 0, '必须存在 park 命令处理分支');
    const end = ps1.indexOf('else if (cmd == "quit")', start);
    assert.ok(end > start, 'park 后应紧接 quit 分支');
    const parkBlock = ps1.slice(start, end);
    assert.match(parkBlock, /_bootHideStart = 0;/, 'park 必须将 _bootHideStart 清零');
    assert.doesNotMatch(parkBlock, /_bootHideStart\s*=\s*(?:Environment\.TickCount|TickMs\(\))/,
      'park 不得重新激活 _bootHideStart');
  });
  test('Serve() 与 HideConsoleWindows() 使用 _bootHideStart != 0 且避免 TickCount 负差值/回绕', () => {
    const ps1 = fs.readFileSync(path.join(__dirname, '..', 'src', 'core', 'win', 'agent.ps1'), 'utf8');
    // boothide 打开时仍记录起始时间并拍快照
    const bootIdx = ps1.indexOf('else if (cmd == "boothide")');
    assert.ok(bootIdx >= 0, '必须存在 boothide 命令处理分支');
    const bootBlock = ps1.slice(bootIdx, ps1.indexOf('else if (cmd == "park")', bootIdx));
    assert.match(bootBlock, /_bootHideStart = TickMs\(\);[\s\S]{0,120}SnapshotConsoles\(\);/,
      'boothide on 时必须通过 TickMs() 开启窗口期并先拍快照');

    // HideConsoleWindows 中必须先判断 _bootHideStart != 0 且 now >= _bootHideStart
    const hideIdx = ps1.indexOf('static void HideConsoleWindows()');
    const snapIdx = ps1.indexOf('static void SnapshotConsoles()', hideIdx);
    const hideBody = ps1.slice(hideIdx, snapIdx);
    assert.match(hideBody, /_bootHideStart != 0 && now >= _bootHideStart && now - _bootHideStart < 20000/,
      'HideConsoleWindows 必须同时检查 _bootHideStart != 0 与 now >= _bootHideStart');

    // Serve 中 10s sweepGap 与 15s 高频通道同样必须先判断 _bootHideStart != 0 与 now >= _bootHideStart
    const serveIdx = ps1.indexOf('public static void Serve(');
    const serveBody = ps1.slice(serveIdx);
    assert.match(serveBody, /_bootHideStart != 0 && now >= _bootHideStart && now - _bootHideStart < 10000/,
      'Serve 的 sweepGap 必须检查 _bootHideStart != 0 与 now >= _bootHideStart');
    assert.match(serveBody, /_bootHideStart != 0 && now >= _bootHideStart && now - _bootHideStart < 15000/,
      'Serve 的高频通道必须检查 _bootHideStart != 0 与 now >= _bootHideStart');
    const csharpCode = ps1.split('\n').map((l) => l.replace(/\/\/.*$/, '')).join('\n');
    assert.doesNotMatch(csharpCode, /Environment\.TickCount/,
      'ApkAgent 计时代码应全部改用单调 TickMs()，避免 32 位回绕');
  });

  console.log('\n[zip 解压上限 · PR #189]');
  test('PR #189：声明 100 字节、实际展开 5MB 的条目必须报错，而不是吃光内存', () => {
    const huge = Buffer.alloc(5 * 1024 * 1024, 0x41);
    const buf = buildZip('bomb.bin', huge, { method: 8, declared: 100 });
    const za = new ZipArchive(buf);
    assert.throws(() => za.read('bomb.bin'), /解压大小超过声明/);
    const file = path.join(TMP, 'bomb.zip');
    fs.writeFileSync(file, buf);
    const zf = new ZipFile(file);
    try {
      assert.throws(() => zf.read('bomb.bin'), /解压大小超过声明/);
    } finally { zf.close(); }
    // 正常条目不受影响；声明与真实长度不符也要拒绝
    const ok = buildZip('ok.txt', 'hello apkstart');
    assert.equal(new ZipArchive(ok).read('ok.txt').toString(), 'hello apkstart');
    const bad = buildZip('bad.txt', 'hello apkstart', { method: 8, declared: 3 });
    assert.throws(() => new ZipArchive(bad).read('bad.txt'), /解压大小与声明不符/);
  });
  await atest('PR #189：流式 pipeTo 超过「声明 + 1MB 余量」也必须中止', async () => {
    const huge = Buffer.alloc(5 * 1024 * 1024, 0x42);
    const file = path.join(TMP, 'bomb-stream.zip');
    fs.writeFileSync(file, buildZip('bomb.bin', huge, { method: 8, declared: 100 }));
    const out = path.join(TMP, 'bomb-stream.out');
    const zf = new ZipFile(file);
    try {
      const dest = fs.createWriteStream(out);
      let err = null;
      try { await zf.pipeTo('bomb.bin', dest); } catch (e) { err = e; }
      assert.ok(err && /解压大小超过声明/.test(err.message), '流式解压也必须抛错');
      dest.destroy();
      assert.ok(fs.statSync(out).size <= 100 + 1024 * 1024, '落盘不能超过声明的 1MB 余量');
    } finally { zf.close(); }
  });

  console.log('\n[安全加固 · shell:open 与窗口代理]');
  test('PR #188：shell:open 在主进程侧只放行 http(s)', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'main.js'), 'utf8');
    const start = src.indexOf("ipcMain.handle('shell:open'");
    const body = src.slice(start, start + 650);
    assert.match(body, /\^https\?:\\\/\\\//, '必须用 http(s) 正则校验');
    assert.match(body, /blocked-scheme/, '非 http(s) 要返回明确错误');
  });
  await atest('issue #186：agent 回环通道带会话 token，超时条目会从 pending 移除', async () => {
    const { WinAgent } = require('../src/core/agent');
    const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'core', 'agent.js'), 'utf8');
    assert.match(src, /randomBytes\(16\)\.toString\('hex'\)/, '每次启动代理要生成随机 token');
    assert.match(src, /'-Token', this\.token/, 'token 要传给 agent.ps1');
    const ps1 = fs.readFileSync(path.join(__dirname, '..', 'src', 'core', 'win', 'agent.ps1'), 'utf8');
    assert.match(ps1, /param\(\[int\]\$Port = 0, \[string\]\$Token = ''\)/, 'agent.ps1 要接收 Token');
    assert.match(ps1, /S\(line, "token"\) != expectedToken/, '每条指令都要校验 token');
    assert.match(ps1, /unauthorized/, '不匹配时拒绝并返回错误');

    const a = new WinAgent();
    a.ensure = async () => {};
    a.token = 'abc123';
    const sent = [];
    a.sock = { write: (s) => sent.push(JSON.parse(s)) };
    const p1 = a.call({ cmd: 'slow' }, 25).catch((e) => e);
    const p2 = a.call({ cmd: 'fast' }, 500);
    await new Promise((r) => setTimeout(r, 1));
    assert.equal(sent[0].token, 'abc123', '请求里必须带 token');
    const r1 = await p1;
    assert.ok(r1 instanceof Error && /超时/.test(r1.message), '第一次调用应超时');
    assert.equal(a.pending.length, 1, '超时条目必须移除，只剩第二次调用');
    a._onData('{"ok":true,"which":"fast"}\n');
    const r2 = await p2;
    assert.equal(r2.which, 'fast', '后续响应必须交给正确的调用');
    assert.equal(a.pending.length, 0);
  });

  console.log('\n[其它 issue 回归]');
  test('issue #196：独立窗口模式下 fit 不再把模拟器窗口隐藏', () => {
    const ps1 = fs.readFileSync(path.join(__dirname, '..', 'src', 'core', 'win', 'agent.ps1'), 'utf8');
    const fitFn = ps1.slice(ps1.indexOf('static void Fit('), ps1.indexOf('static void Raise()'));
    assert.match(fitFn, /if \(_detachedMode\) return;/, 'Fit 在独立模式下必须直接返回');
    const fitCmd = ps1.slice(ps1.indexOf('else if (cmd == "fit")'), ps1.indexOf('else if (cmd == "rotate")'));
    assert.match(fitCmd, /if \(!_detachedMode\)/, 'fit 命令在独立模式下不能再走嵌入逻辑');
    const appwin = fs.readFileSync(path.join(__dirname, '..', 'src', 'core', 'appwin.js'), 'utf8');
    const fitNow = appwin.slice(appwin.indexOf('async fitNow()'), appwin.indexOf('scheduleFit(rounds = 1)'));
    assert.match(fitNow, /if \(this\.detachedMode\) return;/, '独立模式下壳窗口 fitNow 必须跳过');
  });
  test('issue #166：安装 APK 允许版本降级（-d），避免残留高版本卡死', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'core', 'adb.js'), 'utf8');
    const start = src.indexOf('async install(apkPath)');
    const body = src.slice(start, src.indexOf('async installMultiple(', start));
    assert.match(body, /\['install', '-r', '-t', '-d'/, '单 APK 安装要带 -d');
    const multi = src.slice(src.indexOf('async installMultiple('), src.indexOf('async uninstall(', src.indexOf('async installMultiple(')));
    assert.match(multi, /'-d'/, '分片安装也要带 -d');
  });
  test('PR #198：Release 工作流为发布资产生成构建来源证明', () => {
    const yml = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'release.yml'), 'utf8');
    assert.match(yml, /id-token: write/);
    assert.match(yml, /attestations: write/);
    assert.match(yml, /actions\/attest@v4/);
    assert.match(yml, /gh attestation verify/);
  });

  console.log(`\n结果：${passed} 通过，${failed} 失败\n`);
  fs.rmSync(TMP, { recursive: true, force: true });
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error('  异常：', e.stack || e.message);
  process.exit(1);
});
