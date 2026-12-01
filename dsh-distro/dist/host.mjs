#!/usr/bin/env node
/**
 * XWorkmate DSH Distribution Host Launcher.
 *
 * Invoked by Flutter's DshRuntimeSupervisor:
 *   node <runtimeDir>/dist/host.mjs --host 127.0.0.1 --port <port> --profile xworkmate-distro
 *
 * Responsibilities:
 * 1. Prepare $DSH_HOME/profiles/<profileName>/ from bundled profile assets,
 *    preserving user-edited cordis.patch.yml overrides on app upgrades.
 * 2. Link bundled profile/node_modules cleanly so DSH boots instantaneously
 *    without duplicating dependencies into $DSH_HOME.
 * 3. Spawn `@deepseek-ai/dsh` CLI with `--profile <name> --no-open --host <host> --port <port>`.
 */

import { spawn } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const RUNTIME_DIR = resolve(__dirname, '..')

function parseArgs(argv) {
  const opts = {
    host: process.env.DSH_HOST || '127.0.0.1',
    port: Number.parseInt(process.env.DSH_PORT || '19387', 10),
    profile: process.env.DSH_PROFILE || 'xworkmate-distro',
    home: process.env.DSH_HOME?.trim() || '',
  }

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    const next = argv[i + 1]
    if (arg === '--host' && next) {
      opts.host = next
      i += 1
    } else if (arg === '--port' && next) {
      opts.port = Number.parseInt(next, 10)
      i += 1
    } else if (arg === '--profile' && next) {
      opts.profile = next
      i += 1
    } else if (arg === '--home' && next) {
      opts.home = next
      i += 1
    }
  }

  if (!Number.isInteger(opts.port) || opts.port <= 0 || opts.port > 65535) {
    throw new Error(`Invalid port: ${opts.port}`)
  }
  return opts
}

function ensureSymlink(target, linkPath) {
  try {
    const st = lstatSync(linkPath)
    if (st.isSymbolicLink() && readlinkSync(linkPath) === target) {
      return
    }
    rmSync(linkPath, { recursive: true, force: true })
  } catch {
    // Missing path, create below.
  }
  symlinkSync(target, linkPath, process.platform === 'win32' ? 'junction' : 'dir')
}

function syncProfilePackageJson(bundledPkgPath, targetPkgPath) {
  const bundledPkg = JSON.parse(readFileSync(bundledPkgPath, 'utf8'))
  if (!existsSync(targetPkgPath)) {
    copyFileSync(bundledPkgPath, targetPkgPath)
    return
  }

  let existingPkg = null
  try {
    existingPkg = JSON.parse(readFileSync(targetPkgPath, 'utf8'))
  } catch {
    copyFileSync(bundledPkgPath, targetPkgPath)
    return
  }

  const bundledDeps = bundledPkg.dependencies && typeof bundledPkg.dependencies === 'object'
    ? bundledPkg.dependencies
    : {}
  const existingDeps = existingPkg.dependencies && typeof existingPkg.dependencies === 'object'
    ? existingPkg.dependencies
    : {}
  const extraDeps = {}
  for (const [key, val] of Object.entries(existingDeps)) {
    if (!Object.hasOwn(bundledDeps, key)) {
      extraDeps[key] = val
    }
  }

  const bundledBundles = Array.isArray(bundledPkg?.dsh?.profile?.bundles)
    ? bundledPkg.dsh.profile.bundles
    : []
  const existingBundles = Array.isArray(existingPkg?.dsh?.profile?.bundles)
    ? existingPkg.dsh.profile.bundles
    : []
  const mergedBundles = [...bundledBundles]
  for (const b of existingBundles) {
    if (typeof b === 'string' && !mergedBundles.includes(b)) {
      mergedBundles.push(b)
    }
  }

  const mergedPkg = {
    ...bundledPkg,
    dependencies: {
      ...bundledDeps,
      ...extraDeps,
    },
    dsh: {
      ...(bundledPkg.dsh ?? {}),
      profile: {
        ...(bundledPkg.dsh?.profile ?? {}),
        bundles: mergedBundles,
      },
    },
  }
  writeFileSync(targetPkgPath, JSON.stringify(mergedPkg, null, 2) + '\n', 'utf8')
}

function syncProfileNodeModules(bundledNodeModules, targetNodeModules) {
  try {
    const st = lstatSync(targetNodeModules)
    if (st.isSymbolicLink()) {
      rmSync(targetNodeModules, { recursive: true, force: true })
    }
  } catch {
    // Missing directory, create below.
  }
  mkdirSync(targetNodeModules, { recursive: true })

  for (const entry of readdirSync(bundledNodeModules, { withFileTypes: true })) {
    const srcEntry = join(bundledNodeModules, entry.name)
    const dstEntry = join(targetNodeModules, entry.name)
    if (entry.name.startsWith('@') && entry.isDirectory()) {
      try {
        const dstStat = lstatSync(dstEntry)
        if (dstStat.isSymbolicLink()) {
          rmSync(dstEntry, { recursive: true, force: true })
        }
      } catch {
        // Missing scope directory.
      }
      mkdirSync(dstEntry, { recursive: true })
      for (const scoped of readdirSync(srcEntry, { withFileTypes: true })) {
        ensureSymlink(join(srcEntry, scoped.name), join(dstEntry, scoped.name))
      }
    } else {
      ensureSymlink(srcEntry, dstEntry)
    }
  }
}

function ensureProfileBootReady(dshHome, profileName) {
  const bundledProfileDir = join(RUNTIME_DIR, 'profile')
  const bundledPkgJson = join(bundledProfileDir, 'package.json')
  const bundledCordisYml = join(bundledProfileDir, 'cordis.yml')
  const bundledPatchYml = join(bundledProfileDir, 'cordis.patch.yml')
  const bundledCompatJson = join(bundledProfileDir, 'compatibility.json')
  const bundledNodeModules = join(bundledProfileDir, 'node_modules')

  if (!existsSync(bundledPkgJson) || !existsSync(bundledNodeModules)) {
    throw new Error(`Bundled profile is incomplete under ${bundledProfileDir}`)
  }

  const targetProfileDir = join(dshHome, 'profiles', profileName)
  mkdirSync(targetProfileDir, { recursive: true })

  // Keep bundled dependency closure synchronized while preserving user-installed
  // optional plugins in package.json, node_modules, and cordis.patch.yml.
  syncProfilePackageJson(bundledPkgJson, join(targetProfileDir, 'package.json'))
  if (existsSync(bundledCordisYml)) {
    copyFileSync(bundledCordisYml, join(targetProfileDir, 'cordis.yml'))
  }
  if (existsSync(bundledCompatJson)) {
    copyFileSync(bundledCompatJson, join(targetProfileDir, 'compatibility.json'))
  }
  const targetPatchYml = join(targetProfileDir, 'cordis.patch.yml')
  if (!existsSync(targetPatchYml) && existsSync(bundledPatchYml)) {
    copyFileSync(bundledPatchYml, targetPatchYml)
  }

  syncProfileNodeModules(bundledNodeModules, join(targetProfileDir, 'node_modules'))
  return targetProfileDir
}

function main() {
  const opts = parseArgs(process.argv.slice(2))
  const dshHome = opts.home || join(homedir(), '.xworkmate')
  mkdirSync(dshHome, { recursive: true })

  const profileDir = ensureProfileBootReady(dshHome, opts.profile)
  const dshBin = join(RUNTIME_DIR, 'profile', 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js')
  if (!existsSync(dshBin)) {
    throw new Error(`Bundled @deepseek-ai/dsh CLI not found at ${dshBin}`)
  }

  const child = spawn(
    process.execPath,
    [
      dshBin,
      '--profile',
      opts.profile,
      '--no-open',
      '--host',
      opts.host,
      '--port',
      String(opts.port),
    ],
    {
      cwd: profileDir,
      stdio: 'inherit',
      env: {
        ...process.env,
        DSH_HOME: dshHome,
      },
    },
  )

  const forwardSignal = (signal) => {
    if (!child.killed) {
      child.kill(signal)
    }
  }
  process.on('SIGINT', () => forwardSignal('SIGINT'))
  process.on('SIGTERM', () => forwardSignal('SIGTERM'))

  child.on('error', (error) => {
    console.error(`[xworkmate-dsh-host] Failed to spawn dsh: ${error.message}`)
    process.exit(1)
  })
  child.on('exit', (code, signal) => {
    if (signal) {
      process.kill(process.pid, signal)
      return
    }
    process.exit(code ?? 0)
  })
}

try {
  main()
} catch (error) {
  console.error(`[xworkmate-dsh-host] ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
}
