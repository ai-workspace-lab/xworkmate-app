import assert from 'node:assert/strict'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import {
  ensureProfileBootReady,
  syncProfileAllowBuilds,
  syncProfilePackageJson,
} from '../dist/host.mjs'

function createTempDir(prefix) {
  return mkdtempSync(join(tmpdir(), prefix))
}

function createFakeRuntime(rootDir) {
  const runtimeDir = join(rootDir, 'dsh-runtime')
  const bundledProfileDir = join(runtimeDir, 'profile')
  const bundledNodeModules = join(bundledProfileDir, 'node_modules')
  const pkgBrandDir = join(runtimeDir, 'packages', 'xworkmate-ui-brand')
  const pkgAccountDir = join(runtimeDir, 'packages', 'dsh-svcplus-account')

  mkdirSync(pkgBrandDir, { recursive: true })
  mkdirSync(pkgAccountDir, { recursive: true })
  mkdirSync(join(bundledNodeModules, '@ai-workspace-lab'), { recursive: true })
  mkdirSync(join(bundledNodeModules, '@deepseek-ai', 'dsh'), { recursive: true })

  writeFileSync(
    join(pkgBrandDir, 'package.json'),
    JSON.stringify({ name: '@ai-workspace-lab/xworkmate-ui-brand', version: '1.2.0' }, null, 2),
  )
  writeFileSync(
    join(pkgAccountDir, 'package.json'),
    JSON.stringify({ name: '@ai-workspace-lab/dsh-svcplus-account', version: '0.1.0' }, null, 2),
  )

  symlinkSync(
    pkgBrandDir,
    join(bundledNodeModules, '@ai-workspace-lab', 'xworkmate-ui-brand'),
    'dir',
  )
  symlinkSync(
    pkgAccountDir,
    join(bundledNodeModules, '@ai-workspace-lab', 'dsh-svcplus-account'),
    'dir',
  )

  writeFileSync(
    join(bundledProfileDir, 'package.json'),
    JSON.stringify(
      {
        name: 'xworkmate-distro-profile',
        private: true,
        dependencies: {
          '@deepseek-ai/dsh': '0.2.2-rc.5',
          '@ai-workspace-lab/xworkmate-ui-brand': 'workspace:*',
          '@ai-workspace-lab/dsh-svcplus-account': 'workspace:*',
        },
        dsh: {
          profile: {
            bundles: [
              '@ai-workspace-lab/xworkmate-ui-brand',
              '@ai-workspace-lab/dsh-svcplus-account',
            ],
          },
        },
      },
      null,
      2,
    ),
  )
  writeFileSync(join(bundledProfileDir, 'cordis.yml'), '[]\n')
  writeFileSync(join(bundledProfileDir, 'cordis.patch.yml'), '[]\n')
  writeFileSync(join(bundledProfileDir, 'compatibility.json'), '{}\n')
  writeFileSync(
    join(runtimeDir, 'pnpm-workspace.yaml'),
    [
      'packages:',
      '  - "packages/*"',
      '  - "profile"',
      '',
      'allowBuilds:',
      '  "@deepseek-ai/dsh-subprocess-local": true',
      '  esbuild: true',
      '  koffi: true',
      '  node-pty: true',
      '  protobufjs: false',
      '',
    ].join('\n'),
  )

  return {
    runtimeDir,
    bundledProfileDir,
    bundledNodeModules,
    pkgBrandDir,
    pkgAccountDir,
  }
}

test('syncProfilePackageJson rewrites workspace:* specs to link:<realpath> on fresh profile', () => {
  const root = createTempDir('xworkmate-host-test-')
  try {
    const { bundledProfileDir, bundledNodeModules, pkgBrandDir, pkgAccountDir } =
      createFakeRuntime(root)
    const targetPkgPath = join(root, 'target-profile', 'package.json')
    mkdirSync(join(root, 'target-profile'), { recursive: true })

    syncProfilePackageJson(
      join(bundledProfileDir, 'package.json'),
      targetPkgPath,
      bundledNodeModules,
    )

    const written = JSON.parse(readFileSync(targetPkgPath, 'utf8'))
    assert.equal(written.dependencies['@deepseek-ai/dsh'], '0.2.2-rc.5')
    assert.equal(
      written.dependencies['@ai-workspace-lab/xworkmate-ui-brand'],
      `link:${realpathSync(pkgBrandDir).replaceAll('\\', '/')}`,
    )
    assert.equal(
      written.dependencies['@ai-workspace-lab/dsh-svcplus-account'],
      `link:${realpathSync(pkgAccountDir).replaceAll('\\', '/')}`,
    )
    for (const [name, spec] of Object.entries(written.dependencies)) {
      assert.ok(
        !String(spec).startsWith('workspace:'),
        `Expected no workspace: specifier for ${name}, got ${spec}`,
      )
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('syncProfilePackageJson preserves user plugins and refreshes bundled link paths', () => {
  const root = createTempDir('xworkmate-host-test-')
  try {
    const { bundledProfileDir, bundledNodeModules, pkgBrandDir, pkgAccountDir } =
      createFakeRuntime(root)
    const targetDir = join(root, 'target-profile')
    mkdirSync(targetDir, { recursive: true })
    const targetPkgPath = join(targetDir, 'package.json')

    writeFileSync(
      targetPkgPath,
      JSON.stringify(
        {
          name: 'xworkmate-distro-profile',
          private: true,
          dependencies: {
            '@deepseek-ai/dsh': '0.2.2-rc.5',
            '@ai-workspace-lab/xworkmate-ui-brand': 'workspace:*',
            '@ai-workspace-lab/dsh-svcplus-account': 'link:/old/location/dsh-svcplus-account',
            'dsh-mobile-plugin': '0.5.159',
          },
          dsh: {
            profile: {
              bundles: [
                '@ai-workspace-lab/xworkmate-ui-brand',
                'dsh-mobile-plugin',
              ],
            },
          },
        },
        null,
        2,
      ),
    )

    syncProfilePackageJson(
      join(bundledProfileDir, 'package.json'),
      targetPkgPath,
      bundledNodeModules,
    )

    const written = JSON.parse(readFileSync(targetPkgPath, 'utf8'))
    assert.equal(written.dependencies['dsh-mobile-plugin'], '0.5.159')
    assert.equal(
      written.dependencies['@ai-workspace-lab/xworkmate-ui-brand'],
      `link:${realpathSync(pkgBrandDir).replaceAll('\\', '/')}`,
    )
    assert.equal(
      written.dependencies['@ai-workspace-lab/dsh-svcplus-account'],
      `link:${realpathSync(pkgAccountDir).replaceAll('\\', '/')}`,
    )
    assert.ok(written.dsh.profile.bundles.includes('dsh-mobile-plugin'))
    assert.ok(written.dsh.profile.bundles.includes('@ai-workspace-lab/dsh-svcplus-account'))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('syncProfileAllowBuilds seeds bundled build approvals and preserves user settings', () => {
  const root = createTempDir('xworkmate-host-test-')
  try {
    const { runtimeDir } = createFakeRuntime(root)
    const sourceYaml = join(runtimeDir, 'pnpm-workspace.yaml')
    const targetYaml = join(root, 'target-profile', 'pnpm-workspace.yaml')
    mkdirSync(join(root, 'target-profile'), { recursive: true })

    // 1. Fresh profile: creates allowBuilds without copying monorepo packages list.
    syncProfileAllowBuilds(sourceYaml, targetYaml)
    assert.ok(existsSync(targetYaml))
    const freshText = readFileSync(targetYaml, 'utf8')
    assert.ok(!freshText.includes('packages:'), 'must not copy monorepo packages: list into profile')
    assert.match(freshText, /["']?@deepseek-ai\/dsh-subprocess-local["']?:\s*true/)
    assert.match(freshText, /node-pty:\s*true/)
    assert.match(freshText, /protobufjs:\s*false/)

    // 2. Existing profile with user decision + undecided bundled build + minimumReleaseAgeExclude.
    writeFileSync(
      targetYaml,
      [
        'allowBuilds:',
        "  '@deepseek-ai/dsh-subprocess-local': set this to true or false",
        '  koffi: false',
        '  custom-plugin-native: true',
        'minimumReleaseAgeExclude:',
        '  - dsh-mobile-plugin@0.5.159',
        '',
      ].join('\n'),
    )

    syncProfileAllowBuilds(sourceYaml, targetYaml)
    const mergedText = readFileSync(targetYaml, 'utf8')
    assert.match(mergedText, /["']?@deepseek-ai\/dsh-subprocess-local["']?:\s*true/)
    assert.match(mergedText, /koffi:\s*false/, 'must preserve explicit user false decision')
    assert.match(mergedText, /custom-plugin-native:\s*true/, 'must preserve user-added allowBuilds')
    assert.match(mergedText, /node-pty:\s*true/, 'must seed missing bundled allowBuilds')
    assert.match(mergedText, /minimumReleaseAgeExclude:\n\s+- dsh-mobile-plugin@0\.5\.159/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('ensureProfileBootReady prepares runnable profile without workspace:* specifiers', () => {
  const root = createTempDir('xworkmate-host-test-')
  try {
    const { runtimeDir } = createFakeRuntime(root)
    const dshHome = join(root, 'dsh-home')

    const profileDir = ensureProfileBootReady(dshHome, 'xworkmate-distro', runtimeDir)
    const pkg = JSON.parse(readFileSync(join(profileDir, 'package.json'), 'utf8'))
    assert.ok(pkg.dependencies['@ai-workspace-lab/xworkmate-ui-brand'].startsWith('link:'))
    assert.ok(existsSync(join(profileDir, 'pnpm-workspace.yaml')))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
