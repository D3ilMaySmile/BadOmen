import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const args = process.argv.slice(2);
const repoRoot = process.cwd();
const tauriCli = path.join(repoRoot, 'node_modules', '.bin', process.platform === 'win32' ? 'tauri.cmd' : 'tauri');

const env = { ...process.env };
let createdJunction = null;
let tempTargetDir = null;

if (process.platform === 'win32') {
  const cargoBin = path.join(os.homedir(), '.cargo', 'bin');
  if (fs.existsSync(cargoBin)) {
    env.PATH = `${cargoBin};${env.PATH ?? ''}`;
  }

  // Detect whether MSVC cl.exe is available; otherwise configure GNU + WinLibs cleanly
  const hasMsvc = spawnSync('where.exe', ['cl.exe'], { env, stdio: 'ignore' }).status === 0;
  if (!hasMsvc) {
    const wingetPkgs = path.join(os.homedir(), 'AppData', 'Local', 'Microsoft', 'WinGet', 'Packages');
    let winlibsMingw = null;
    if (fs.existsSync(wingetPkgs)) {
      for (const entry of fs.readdirSync(wingetPkgs)) {
        if (entry.startsWith('BrechtSanders.WinLibs')) {
          const candidate = path.join(wingetPkgs, entry, 'mingw64');
          if (fs.existsSync(path.join(candidate, 'bin', 'gcc.exe'))) {
            winlibsMingw = candidate;
            break;
          }
        }
      }
    }

    if (winlibsMingw) {
      const safeRoot = path.dirname(repoRoot);
      const junctionPath = path.join(safeRoot, '_bad_omen_mingw64');
      if (!fs.existsSync(junctionPath)) {
        spawnSync('cmd.exe', ['/c', 'mklink', '/J', junctionPath, winlibsMingw], { stdio: 'ignore' });
        createdJunction = junctionPath;
      }
      env.PATH = `${path.join(junctionPath, 'bin')};${env.PATH ?? ''}`;
    }

    const selfContainedGcc = path.join(
      os.homedir(),
      '.rustup',
      'toolchains',
      'stable-x86_64-pc-windows-gnu',
      'lib',
      'rustlib',
      'x86_64-pc-windows-gnu',
      'bin',
      'self-contained',
      'x86_64-w64-mingw32-gcc.exe'
    );
    if (fs.existsSync(selfContainedGcc)) {
      env.CARGO_TARGET_X86_64_PC_WINDOWS_GNU_LINKER = selfContainedGcc;
    }

    // GNU windres fails on spaces in target path; build in space-free sibling directory if needed
    if (repoRoot.includes(' ')) {
      tempTargetDir = path.join(path.dirname(repoRoot), '_bad_omen_target');
      env.CARGO_TARGET_DIR = tempTargetDir;
    }

    // Use GNU toolchain without mutating ~/.rustup/settings.toml
    env.RUSTUP_TOOLCHAIN = 'stable-x86_64-pc-windows-gnu';
  }
}

const isWin = process.platform === 'win32';
const result = isWin
  ? spawnSync('cmd.exe', ['/c', tauriCli, ...args], { env, stdio: 'inherit' })
  : spawnSync(tauriCli, args, { env, stdio: 'inherit' });

if (result.status === 0 && args[0] === 'build' && process.platform === 'win32') {
  const effectiveTarget = tempTargetDir ?? path.join(repoRoot, 'src-tauri', 'target');
  const distWin = path.join(repoRoot, 'dist-windows');
  fs.mkdirSync(distWin, { recursive: true });

  const copyIfExists = (src, dest) => {
    if (!fs.existsSync(src)) return;
    try {
      const oldBackup = `${dest}.old`;
      if (fs.existsSync(oldBackup)) {
        try {
          fs.unlinkSync(oldBackup);
        } catch {
          // ignore locked old backup
        }
      }
      if (fs.existsSync(dest)) {
        try {
          fs.copyFileSync(src, dest);
          return;
        } catch (err) {
          if (err && err.code === 'EBUSY') {
            fs.renameSync(dest, oldBackup);
          } else {
            throw err;
          }
        }
      }
      fs.copyFileSync(src, dest);
    } catch (err) {
      throw err;
    }
  };

  copyIfExists(path.join(effectiveTarget, 'release', 'bad-omen.exe'), path.join(distWin, 'bad-omen.exe'));
  copyIfExists(path.join(effectiveTarget, 'release', 'WebView2Loader.dll'), path.join(distWin, 'WebView2Loader.dll'));

  const nsisDir = path.join(effectiveTarget, 'release', 'bundle', 'nsis');
  if (fs.existsSync(nsisDir)) {
    for (const f of fs.readdirSync(nsisDir)) {
      if (f.endsWith('.exe')) {
        copyIfExists(path.join(nsisDir, f), path.join(distWin, f));
      }
    }
  }
}

if (createdJunction && fs.existsSync(createdJunction)) {
  spawnSync('cmd.exe', ['/c', 'rmdir', createdJunction], { stdio: 'ignore' });
}

process.exit(result.status ?? 1);
