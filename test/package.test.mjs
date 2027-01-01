import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))

test('manifest targets exist and declare the DSH bundle and client faces', () => {
  assert.equal(pkg.name, 'dsh-archive-cleanup')
  assert.equal(pkg.type, 'module')
  assert.match(pkg.description, /会话清理/)
  assert.match(pkg.engines.dsh, /0\.4\.0-rc\.1/)
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(pkg.dsh.client.platform, 'web')
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-settings'))
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-locale'))
  const targets = [
    pkg.main,
    pkg.exports['.'],
    pkg.exports['./client'],
    pkg.exports['./icon'],
    pkg.icon,
    pkg.dsh.bundle.patch,
  ]
  for (const rel of targets) {
    const file = path.join(root, rel)
    assert.ok(existsSync(file), `missing ${rel}`)
    assert.ok(statSync(file).isFile(), `${rel} is not a file`)
  }
  for (const rel of pkg.files) {
    if (rel.includes('*')) continue
    assert.ok(existsSync(path.join(root, rel)), `files entry missing: ${rel}`)
  }
})

test('display metadata, icon, and README are complete', () => {
  for (const locale of ['en', 'zh']) {
    const meta = JSON.parse(readFileSync(path.join(root, 'locale', `${locale}.json`), 'utf8')).meta
    assert.equal(typeof meta.title, 'string')
    assert.equal(meta.title, '会话清理')
    assert.equal(typeof meta.description, 'string')
    assert.ok(meta.description.length > 30)
    assert.equal(meta.detail, undefined, 'this bundle uses the README fallback')
  }
  const icon = readFileSync(path.join(root, 'icon.svg'), 'utf8')
  assert.match(icon, /^<svg[\s>]/)
  assert.ok(statSync(path.join(root, 'icon.svg')).size <= 256 * 1024)
  const readme = readFileSync(path.join(root, 'README.md'), 'utf8')
  assert.match(readme, /dsh plugin --profile web add dsh-archive-cleanup/)
  assert.match(readme, /归档删除/)
  assert.match(readme, /workspaceRegistry\.deleteSession/)
})
