#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORKTREE_ROOT = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const options = {
    sourceDir: path.join(WORKTREE_ROOT, 'dsh-distro'),
    outDir: path.join(WORKTREE_ROOT, 'build', 'dsh-runtime'),
    macosResources: false,
    macosResourcesDir: path.join(
      WORKTREE_ROOT,
      'macos',
      'Runner',
      'Resources',
      'dsh-runtime',
    ),
    bundleNode: false,
    nodeBin: process.execPath,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    switch (arg) {
      case '--source':
        options.sourceDir = path.resolve(requireNextArg(argv, i, arg));
        i += 1;
        break;
      case '--out':
        options.outDir = path.resolve(requireNextArg(argv, i, arg));
        i += 1;
        break;
      case '--macos-resources':
        options.macosResources = true;
        break;
      case '--macos-resources-dir':
        options.macosResourcesDir = path.resolve(requireNextArg(argv, i, arg));
        i += 1;
        break;
      case '--bundle-node':
        options.bundleNode = true;
        break;
      case '--node-bin':
        options.nodeBin = path.resolve(requireNextArg(argv, i, arg));
        i += 1;
        break;
      case '--help':
      case '-h':
        printHelp();
        process.exit(0);
      default:
        throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return options;
}

function requireNextArg(argv, index, flag) {
  const value = argv[index + 1];
  if (!value || value.startsWith('-')) {
    throw new Error(`Missing value for ${flag}`);
  }
  return value;
}

function printHelp() {
  console.log(`Usage: node scripts/bundle-dsh-runtime.mjs [options]

Options:
  --source <dir>               Source dsh-distro directory (default: <root>/dsh-distro)
  --out <dir>                  Output staging directory (default: <root>/build/dsh-runtime)
  --macos-resources            Copy staged runtime into macos/Runner/Resources/dsh-runtime
  --macos-resources-dir <dir>  Override macOS Resources target directory
  --bundle-node                Copy the local Node binary into <out>/node/bin/node
  --node-bin <path>            Node executable used for metadata/bundling (default: process.execPath)
  -h, --help                   Show this help message
`);
}

function safeCopyDir(srcDir, dstDir, { filter, dereference = false } = {}) {
  if (!fs.existsSync(srcDir)) {
    return false;
  }
  fs.mkdirSync(dstDir, { recursive: true });
  fs.cpSync(srcDir, dstDir, {
    recursive: true,
    dereference,
    verbatimSymlinks: !dereference,
    force: true,
    filter: filter ?? ((src) => !src.endsWith(`${path.sep}.DS_Store`)),
  });
  return true;
}

function stageBuiltPackages(sourcePackagesDir, targetPackagesDir) {
  if (!fs.existsSync(sourcePackagesDir)) {
    return [];
  }
  fs.mkdirSync(targetPackagesDir, { recursive: true });
  const staged = [];
  for (const entry of fs.readdirSync(sourcePackagesDir, { withFileTypes: true })) {
    if (!entry.isDirectory() && !entry.isSymbolicLink()) {
      continue;
    }
    const pkgSrc = path.join(sourcePackagesDir, entry.name);
    const pkgDst = path.join(targetPackagesDir, entry.name);
    fs.mkdirSync(pkgDst, { recursive: true });

    for (const fileName of ['package.json', 'cordis.patch.yml', 'icon.svg']) {
      const filePath = path.join(pkgSrc, fileName);
      if (fs.existsSync(filePath)) {
        fs.copyFileSync(filePath, path.join(pkgDst, fileName));
      }
    }

    for (const sub of ['lib', 'dist', 'build', 'assets', 'public', 'bin', 'locale', 'docs']) {
      safeCopyDir(path.join(pkgSrc, sub), path.join(pkgDst, sub));
    }

    const pkgNodeModules = path.join(pkgSrc, 'node_modules');
    if (fs.existsSync(pkgNodeModules)) {
      safeCopyDir(pkgNodeModules, path.join(pkgDst, 'node_modules'), {
        filter: (src) => !src.includes(`${path.sep}.cache`),
      });
    }

    staged.push(entry.name);
  }
  return staged;
}

function resolveEntrypoint(stagedDir, pkgJson) {
  if (pkgJson && typeof pkgJson.main === 'string' && pkgJson.main.trim()) {
    return pkgJson.main.trim();
  }
  const candidates = [
    path.join('dist', 'host.mjs'),
    path.join('dist', 'host.js'),
    path.join('bin', 'dsh-host.mjs'),
    path.join('profile', 'host.mjs'),
    path.join('packages', 'dsh-host', 'dist', 'index.js'),
  ];
  for (const rel of candidates) {
    if (fs.existsSync(path.join(stagedDir, rel))) {
      return rel.split(path.sep).join('/');
    }
  }
  return 'dist/host.mjs';
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  const manifestPath = path.join(options.sourceDir, 'distro.manifest.json');
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Missing distro manifest at ${manifestPath}`);
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  let sourcePkg = null;
  const sourcePkgPath = path.join(options.sourceDir, 'package.json');
  if (fs.existsSync(sourcePkgPath)) {
    sourcePkg = JSON.parse(fs.readFileSync(sourcePkgPath, 'utf8'));
  }

  fs.rmSync(options.outDir, { recursive: true, force: true });
  fs.mkdirSync(options.outDir, { recursive: true });

  fs.copyFileSync(manifestPath, path.join(options.outDir, 'distro.manifest.json'));
  if (sourcePkgPath && fs.existsSync(sourcePkgPath)) {
    fs.copyFileSync(sourcePkgPath, path.join(options.outDir, 'package.json'));
  }
  const sourceWorkspaceYamlPath = path.join(options.sourceDir, 'pnpm-workspace.yaml');
  if (fs.existsSync(sourceWorkspaceYamlPath)) {
    fs.copyFileSync(
      sourceWorkspaceYamlPath,
      path.join(options.outDir, 'pnpm-workspace.yaml'),
    );
  }

  const hasProfile = safeCopyDir(
    path.join(options.sourceDir, 'profile'),
    path.join(options.outDir, 'profile'),
  );
  const hasDist = safeCopyDir(
    path.join(options.sourceDir, 'dist'),
    path.join(options.outDir, 'dist'),
  );
  const stagedPackages = stageBuiltPackages(
    path.join(options.sourceDir, 'packages'),
    path.join(options.outDir, 'packages'),
  );
  const hasNodeModules = safeCopyDir(
    path.join(options.sourceDir, 'node_modules'),
    path.join(options.outDir, 'node_modules'),
    {
      filter: (src) =>
        !src.includes(`${path.sep}.cache`) &&
        !src.endsWith(`${path.sep}.DS_Store`),
    },
  );

  let bundledNodeRelative = null;
  if (options.bundleNode) {
    if (!fs.existsSync(options.nodeBin)) {
      throw new Error(`Node binary not found at ${options.nodeBin}`);
    }
    const exeName = process.platform === 'win32' ? 'node.exe' : 'node';
    const targetNodeDir = path.join(options.outDir, 'node', 'bin');
    fs.mkdirSync(targetNodeDir, { recursive: true });
    const targetNodePath = path.join(targetNodeDir, exeName);
    fs.copyFileSync(options.nodeBin, targetNodePath);
    if (process.platform !== 'win32') {
      fs.chmodSync(targetNodePath, 0o755);
    }
    bundledNodeRelative = `node/bin/${exeName}`;
  }

  const entrypoint = resolveEntrypoint(options.outDir, sourcePkg);
  const runtimeMeta = {
    schemaVersion: 1,
    distroName: manifest.name ?? 'xworkmate-dsh-distro',
    distroVersion: manifest.version ?? '0.0.0',
    profileName: manifest.kernel?.profileName ?? 'xworkmate-distro',
    entrypoint,
    healthPath: '/',
    nodeBinary: bundledNodeRelative,
    node: {
      version: process.version,
      expectedVersion: manifest.kernel?.nodeVersion ?? null,
      platform: process.platform,
      arch: process.arch,
      executable: options.nodeBin,
    },
    staged: {
      profile: hasProfile,
      dist: hasDist,
      nodeModules: hasNodeModules,
      packages: stagedPackages,
    },
    stagedAt: new Date().toISOString(),
  };

  fs.writeFileSync(
    path.join(options.outDir, 'runtime-meta.json'),
    `${JSON.stringify(runtimeMeta, null, 2)}\n`,
    'utf8',
  );

  if (options.macosResources) {
    fs.rmSync(options.macosResourcesDir, { recursive: true, force: true });
    safeCopyDir(options.outDir, options.macosResourcesDir);
  }

  console.log(
    JSON.stringify(
      {
        status: 'ok',
        outDir: options.outDir,
        macosResourcesDir: options.macosResources
          ? options.macosResourcesDir
          : null,
        entrypoint,
        stagedPackages,
      },
      null,
      2,
    ),
  );
}

try {
  main();
} catch (error) {
  console.error(`[bundle-dsh-runtime] ${error.message}`);
  process.exit(1);
}
