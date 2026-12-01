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
  readlinkSync,
  rmSync,
  symlinkSync,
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

  // Keep profile dependency closure and compatibility rules synchronized with
  // the shipped app version, while preserving user-modified cordis.patch.yml.
  copyFileSync(bundledPkgJson, join(targetProfileDir, 'package.json'))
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

  const targetNodeModules = join(targetProfileDir, 'node_modules')
  let needsLink = true
  try {
    const st = lstatSync(targetNodeModules)
    if (st.isSymbolicLink() && readlinkSync(targetNodeModules) === bundledNodeModules) {
      needsLink = false
    } else {
      rmSync(targetNodeModules, { recursive: true, force: true })
    }
  } catch {
    needsLink = true
  }
  if (needsLink) {
    symlinkSync(bundledNodeModules, targetNodeModules, process.platform === 'win32' ? 'junction' : 'dir')
  }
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
