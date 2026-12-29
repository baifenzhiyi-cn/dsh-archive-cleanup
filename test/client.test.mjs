import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')

function loadClientModule() {
  let definition
  const sandbox = {
    window: {
      __ModuleLoader__: {
        load(value) {
          definition = value
        },
      },
    },
  }
  vm.runInNewContext(source, sandbox, { filename: 'client.js' })
  assert.ok(definition, 'client.js must register a module with __ModuleLoader__')
  return definition
}

function placeholderSet(value) {
  return [...value.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort()
}

test('client module registers the settings section and icon with localized copy', () => {
  const definition = loadClientModule()
  assert.equal(definition.id, 'dsh-archive-cleanup')

  const fakeReact = {
    createElement() {},
    Fragment: {},
    useState() {},
    useEffect() {},
    useCallback(fn) { return fn },
    useMemo(fn) { return fn() },
    useRef(value) { return { current: value } },
    useId() { return 'test-id' },
  }
  const plugin = definition.factory((name) => {
    if (name === 'react') return fakeReact
    throw new Error(`unexpected module request: ${name}`)
  })
  assert.deepEqual(Array.from(plugin.inject), ['slots', 'locale'])

  const dictionaries = []
  const registrations = []
  const ctx = {
    effect(factory) { return factory() },
    locale: {
      register(namespace, dicts) {
        dictionaries.push({ namespace, dicts })
        return () => {}
      },
      bind(namespace) {
        return key => `${namespace}:${key}`
      },
    },
    slots: {
      inject(_key, callback) { return callback() },
      register(options, component) {
        registrations.push({ options, component })
        return () => {}
      },
    },
  }
  plugin.apply(ctx)

  assert.equal(dictionaries.length, 1)
  assert.equal(dictionaries[0].namespace, 'dsh-archive-cleanup')
  const { zh, en } = dictionaries[0].dicts
  assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort())
  for (const key of Object.keys(zh)) {
    assert.deepEqual(placeholderSet(zh[key]), placeholderSet(en[key]), `placeholder mismatch for ${key}`)
  }
  const usedKeys = new Set()
  for (const call of source.matchAll(/\btr\(([^)]*)\)/g)) {
    // Ignore comparison operands such as `scope === 'archived'` inside a
    // translated ternary; only keys used as copy identifiers remain.
    const args = call[1].replace(/(?:===|!==)\s*'[^']*'/g, '')
    for (const literal of args.matchAll(/'([^']+)'/g)) usedKeys.add(literal[1])
  }
  usedKeys.add('nav')
  for (const key of usedKeys) {
    assert.ok(Object.prototype.hasOwnProperty.call(zh, key), `missing zh key for tr('${key}')`)
    assert.ok(Object.prototype.hasOwnProperty.call(en, key), `missing en key for tr('${key}')`)
  }
  assert.equal(zh.nav, '会话清理')
  assert.equal(en.nav, 'Session cleanup')

  const section = registrations.find(entry => entry.options.name === 'settings.section')
  assert.ok(section)
  assert.equal(section.options.id, 'archive-cleanup')
  assert.equal(typeof section.component, 'function')
  assert.equal(section.options.label(), 'dsh-archive-cleanup:nav')
  const injected = section.options.inject()
  assert.equal(typeof injected.tr, 'function')

  const icon = registrations.find(entry => entry.options.name === 'settings.section.icon')
  assert.ok(icon)
  assert.equal(icon.options.id, 'archive-cleanup')
  assert.equal(typeof icon.component, 'function')
})
