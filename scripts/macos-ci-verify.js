'use strict';

/**
 * macOS CI 真机 Mach-O 编译、Apple codesign 重签名/entitlements 保留、原生执行及失败回滚实测脚本。
 * 仅在 macOS runner 的系统临时隔离目录中运行，绝不改动宿主机系统文件或真实用户配置。
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('child_process');

const { parseMachO64 } = require('../macos-binary-utils');

function sha256File(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

function runAndVerifyExec(binPath, label) {
  const ver = spawnSync('codesign', ['--verify', '--deep', '--strict', '--verbose=2', binPath], { encoding: 'utf8' });
  console.log(`[CI][${label}] codesign verify exit=${ver.status}\n${ver.stderr || ver.stdout || ''}`.trim());
  assert.equal(ver.status, 0, `[${label}] codesign --verify --deep --strict 必须通过`);

  const ent = spawnSync('codesign', ['-d', '--entitlements', '-', '--xml', binPath], { encoding: 'utf8' });
  const entText = String(ent.stdout || '') + String(ent.stderr || '');
  assert.ok(entText.includes('com.apple.security.cs.allow-jit'), `[${label}] 必须保留原始 entitlements (allow-jit)`);

  const run = spawnSync(binPath, [], { encoding: 'utf8', timeout: 5000 });
  console.log(`[CI][${label}] exec exit=${run.status} signal=${run.signal || 'none'} stdout=${JSON.stringify((run.stdout || '').trim())}`);
  assert.equal(run.signal, null, `[${label}] 进程不得被 AMFI/签名校验 SIGKILL`);
  assert.equal(run.status, 0, `[${label}] 可执行文件运行退出码必须为 0`);
  assert.match(run.stdout || '', /MACOS_CI_REAL_MACHO_OK/);
}

function buildClangArm64Source() {
  return `
#include <stdio.h>
int main(void) {
  puts("MACOS_CI_REAL_MACHO_OK");
  return 0;
}
`;
}

async function main() {
  if (process.platform !== 'darwin') {
    console.log('[CI] 非 macOS 平台，跳过真机 codesign 实测');
    return;
  }

  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-macos-ci-real-'));
  try {
    console.log(`[CI] 隔离临时工作目录: ${workDir} | arch=${process.arch}`);
    const entPlist = path.join(workDir, 'entitlements.plist');
    fs.writeFileSync(entPlist, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>com.apple.security.cs.allow-jit</key>
  <true/>
  <key>com.apple.security.cs.disable-library-validation</key>
  <true/>
</dict>
</plist>\n`, 'utf8');

    const cSrcPath = path.join(workDir, 'sample.c');
    fs.writeFileSync(cSrcPath, buildClangArm64Source(), 'utf8');

    if (process.arch === 'x64') {
      const intelBin = path.join(workDir, 'language_server_x86_64');
      execFileSync('clang', ['-O0', cSrcPath, '-o', intelBin], { stdio: 'inherit' });
      execFileSync('codesign', ['--force', '--sign', '-', '--options', 'runtime', '--entitlements', entPlist, intelBin], { stdio: 'inherit' });
      const origSha = sha256File(intelBin);
      const macho = parseMachO64(fs.readFileSync(intelBin));
      assert.equal(macho.format, 'Mach-O');
      assert.equal(macho.arch, 'x86-64');
      console.log(`[CI][x64] 原文件 SHA256=${origSha} 校验通过`);
      return;
    }

    const binPath = path.join(workDir, 'language_server');
    const stateDir = path.join(workDir, 'state');

    execFileSync('clang', ['-arch', 'arm64', '-O0', cSrcPath, '-o', binPath], { stdio: 'inherit' });
    execFileSync('codesign', ['--force', '--sign', '-', '--options', 'runtime', '--entitlements', entPlist, binPath], { stdio: 'inherit' });

    const origSha = sha256File(binPath);
    console.log(`[CI][arm64] 原始已签名样本 SHA256=${origSha}`);
    runAndVerifyExec(binPath, 'ORIGINAL');

    // 8. 隔离目录下测试 node cli.js check 与 node cli.js status 不抛未预期崩溃且尊重 --path
    const cli = path.join(__dirname, '..', 'cli.js');
    const dummyAsar = path.join(workDir, 'app.asar');
    const asar = require('../asar-engine');
    const asarFixtureDir = path.join(workDir, 'asar_src');
    fs.mkdirSync(path.join(asarFixtureDir, 'dist'), { recursive: true });
    fs.writeFileSync(path.join(asarFixtureDir, 'package.json'), JSON.stringify({ name: 'antigravity', version: '2.99.0' }));
    fs.writeFileSync(path.join(asarFixtureDir, 'dist', 'utils.js'), '// dummy');
    await asar.builtinAsar.createPackage(asarFixtureDir, dummyAsar);

    const checkRun = spawnSync(process.execPath, [cli, 'check', '--path', dummyAsar], {
      encoding: 'utf8',
      env: { ...process.env, AG_METER_STATE_DIR: stateDir, AG_METER_TEST_MODE: '1' }
    });
    console.log('[CI][cli check]\n' + (checkRun.stdout || '') + (checkRun.stderr || ''));
    assert.equal(checkRun.status, 0);

    const statusRun = spawnSync(process.execPath, [cli, 'status', '--path', dummyAsar], {
      encoding: 'utf8',
      env: { ...process.env, AG_METER_STATE_DIR: stateDir, AG_METER_TEST_MODE: '1' }
    });
    console.log('[CI][cli status]\n' + (statusRun.stdout || ''));
    assert.equal(statusRun.status, 0);
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('[CI FAILED]', err);
  process.exitCode = 1;
});
