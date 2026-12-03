import assert from 'node:assert/strict'
import test from 'node:test'
import { apply, internals } from '../index.js'

function req({ method = 'GET', url = '/', headers = {} } = {}) {
  return { method, url, headers }
}

test('index transform injects host ownership and online markers once', () => {
  const first = internals.transform('<html><head></head><body></body></html>')
  assert.match(first, /__DSH_TRANSPORT__/)
  assert.match(first, /__DSH_ONLINE_FORCE__/)

  const second = internals.transform(first)
  assert.equal(second.match(/__DSH_TRANSPORT__/g).length, 1)
  assert.equal(second.match(/__DSH_ONLINE_FORCE__/g).length, 1)
})

test('auto auth trusts only the default local DSH endpoints', () => {
  const config = internals.withDefaults()
  assert.deepEqual(config.autoAuthHosts, [
    '127.0.0.1:3080',
    'localhost:3080',
  ])
  assert.equal(internals.isAutoAuthRequest(req({ headers: { host: '127.0.0.1:3080' } }), config), true)
  assert.equal(internals.isAutoAuthRequest(req({ headers: { host: 'localhost:3080' } }), config), true)
  assert.equal(internals.isAutoAuthRequest(req({ headers: { host: 'localhost:3081' } }), config), false)
  assert.equal(internals.isAutoAuthRequest(req({ headers: { host: 'example.test' } }), config), false)
})

test('an explicit empty host list disables auto auth', () => {
  const config = internals.withDefaults({ autoAuthHosts: [] })
  assert.equal(internals.isAutoAuthRequest(req({ headers: { host: '127.0.0.1:3080' } }), config), false)
})

test('Fetch requests support local hosts, forwarded hosts, and proxy secrets', () => {
  const config = internals.withDefaults({
    autoAuthHosts: ['127.0.0.1', 'dsh.example.test'],
    proxySecretHeader: 'X-DSH-Domain-Trust',
    proxySecretValue: 'secret',
  })
  const request = (headers) => new Request('http://dsh.invalid/', { headers })
  assert.equal(internals.isAutoAuthRequest(request({ host: '127.0.0.1:3080', 'X-DSH-Domain-Trust': 'secret' }), config), true)
  assert.equal(internals.isAutoAuthRequest(request({ host: '127.0.0.1:3080', 'X-Forwarded-Host': 'dsh.example.test', 'X-DSH-Domain-Trust': 'secret' }), config), true)
  assert.equal(internals.isAutoAuthRequest(request({ host: '127.0.0.1:3080', 'X-DSH-Domain-Trust': 'wrong' }), config), false)
  assert.equal(internals.isAutoAuthRequest(request({ host: 'untrusted.example', 'X-DSH-Domain-Trust': 'secret' }), config), false)
})

test('auto auth allows only configured external hosts', () => {
  const config = internals.withDefaults({
    autoAuthHosts: ['dsh.example.test', 'localhost:18080'],
  })

  assert.equal(internals.isAutoAuthRequest(req({
    headers: {
      host: '127.0.0.1:3080',
      'x-forwarded-host': 'dsh.example.test',
      'x-forwarded-proto': 'http',
    },
  }), config), true)

  assert.equal(internals.isAutoAuthRequest(req({
    headers: {
      host: '127.0.0.1:3080',
      'x-forwarded-host': 'other.example.test',
      'x-forwarded-proto': 'http',
    },
  }), config), false)

  assert.equal(internals.isAutoAuthRequest(req({
    headers: { host: 'localhost:18080' },
  }), config), true)
})

test('auto auth ignores token requests and non-root paths', () => {
  const config = internals.withDefaults({
    autoAuthHosts: ['dsh.example.test'],
  })

  assert.equal(internals.isAutoAuthRequest(req({
    url: '/?token=abc',
    headers: { host: 'dsh.example.test' },
  }), config), false)

  assert.equal(internals.isAutoAuthRequest(req({
    url: '/api',
    headers: { host: 'dsh.example.test' },
  }), config), false)
})

test('proxy secret must match when configured', () => {
  const config = internals.withDefaults({
    autoAuthHosts: ['dsh.example.test'],
    proxySecretHeader: 'X-DSH-Domain-Trust',
    proxySecretValue: 'secret',
  })

  assert.equal(internals.isAutoAuthRequest(req({
    headers: {
      host: 'dsh.example.test',
      'x-dsh-domain-trust': 'secret',
    },
  }), config), true)

  assert.equal(internals.isAutoAuthRequest(req({
    headers: {
      host: 'dsh.example.test',
      'x-dsh-domain-trust': 'wrong',
    },
  }), config), false)
})

test('apply redirects unauthenticated index requests through DSH authenticatedUrl', () => {
  const connection = {
    authorizeIndex(req, res) {
      res.writeHead(401)
      res.end()
      return false
    },
    authenticatedUrl(baseUrl) {
      return `${baseUrl}/?token=generated`
    },
  }
  const ctx = {
    webServer: {
      tapIndex() {
        return () => {}
      },
    },
    effect(dispose) {
      return dispose
    },
    inject(deps, callback) {
      if (deps.includes('connection')) callback({ connection, effect: this.effect })
    },
  }
  apply(ctx, {
    autoAuthHosts: ['dsh.example.test'],
  })

  let status
  let headers
  let ended = false
  const allowed = connection.authorizeIndex(req({
    headers: {
      host: '127.0.0.1:3080',
      'x-forwarded-host': 'dsh.example.test',
      'x-forwarded-proto': 'http',
    },
  }), {
    writeHead(nextStatus, nextHeaders) {
      status = nextStatus
      headers = nextHeaders
    },
    end() {
      ended = true
    },
  })

  assert.equal(allowed, false)
  assert.equal(status, 303)
  assert.equal(headers.location, 'http://dsh.example.test/?token=generated')
  assert.equal(ended, true)
})

test('apply reads namespace snapshot from settings.describe when settings is available', () => {
  const describeCalls = []
  const listeners = []
  const ctx = {
    webServer: {
      tapIndex() {
        return () => {}
      },
    },
    effect(fn) {
      const dispose = typeof fn === 'function' ? fn() : fn
      return typeof dispose === 'function' ? dispose : () => {}
    },
    inject(deps, callback) {
      if (deps.includes('settings')) {
        const settingsCtx = {
          settings: {
            describe(options) {
              describeCalls.push(options)
              return [
                { ns: 'other-plugin', value: {} },
                { ns: 'dsh-domain-trust', value: { autoAuthHosts: ['dsh.example.test'] } },
              ]
            },
          },
          effect(fn) {
            const dispose = typeof fn === 'function' ? fn() : fn
            return typeof dispose === 'function' ? dispose : () => {}
          },
          on(event, handler, options) {
            listeners.push({ event, handler, options })
            return () => {}
          },
        }
        callback(settingsCtx)
      }
    },
  }

  apply(ctx)

  assert.ok(describeCalls.length >= 1)
  assert.deepEqual(describeCalls[0], { redactSecrets: false })
  assert.equal(listeners.length, 1)
  assert.equal(listeners[0].event, 'settings/document-updated')
  assert.deepEqual(listeners[0].options, { global: true })
})

test('configured hosts enable auto auth from the current settings snapshot', () => {
  let settingsState = { autoAuthHosts: ['dsh.example.test'] }
  const connection = {
    authorizeIndex(req, res) {
      res.writeHead(401)
      res.end()
      return false
    },
    authenticatedUrl(baseUrl) {
      return `${baseUrl}/?token=generated`
    },
  }
  const ctx = {
    webServer: {
      tapIndex() {
        return () => {}
      },
    },
    effect(fn) {
      const dispose = typeof fn === 'function' ? fn() : fn
      return typeof dispose === 'function' ? dispose : () => {}
    },
    inject(deps, callback) {
      if (deps.includes('settings')) {
        const settingsCtx = {
          settings: {
            describe() {
              return [{ ns: 'dsh-domain-trust', value: settingsState }]
            },
          },
          effect(fn) {
            const dispose = typeof fn === 'function' ? fn() : fn
            return typeof dispose === 'function' ? dispose : () => {}
          },
          on() {
            return () => {}
          },
        }
        callback(settingsCtx)
      }
      if (deps.includes('connection')) callback({ connection, effect: this.effect })
    },
  }

  apply(ctx)

  let status
  connection.authorizeIndex(req({
    headers: { host: 'dsh.example.test' },
  }), {
    writeHead(nextStatus) {
      status = nextStatus
    },
    end() {},
  })

  assert.equal(status, 303)
})

test('apply supports DSH 0.2.3+ webserver/request + connection.admit + webserver/entry-url auto auth', async () => {
  let requestHandler
  let admitResult = { rejection: 401 }
  const webServer = {
    tapIndex() {
      return () => {}
    },
  }
  const connection = {
    admit() {
      return admitResult
    },
  }
  const ctx = {
    webServer,
    effect(fn) {
      return fn
    },
    inject(deps, callback) {
      if (deps.includes('connection')) {
        callback({
          connection,
          effect: this.effect,
          inject(innerDeps, innerCallback) {
            if (innerDeps.includes('connection.authentication')) {
              innerCallback({
                connection,
                on(event, handler) {
                  if (event === 'webserver/request') requestHandler = handler
                },
                emit(target, event, baseUrl, entries) {
                  assert.equal(target, webServer)
                  assert.equal(event, 'webserver/entry-url')
                  entries.push({ label: 'dsh web', url: `${baseUrl}/?token=generated-v2`, open: true })
                },
              })
            }
          },
        })
      }
    },
  }

  apply(ctx, {
    autoAuthHosts: ['dsh.example.test'],
    proxySecretHeader: undefined,
    proxySecretEnv: undefined,
  })

  assert.equal(typeof requestHandler, 'function')

  // Unauthenticated trusted host (401) -> 303 redirect with signed entry URL
  let status
  let headers
  let ended = false
  let nextCalled = false
  await requestHandler(
    req({ headers: { host: 'dsh.example.test', 'x-forwarded-proto': 'https' } }),
    {
      writeHead(nextStatus, nextHeaders) {
        status = nextStatus
        headers = nextHeaders
      },
      end() {
        ended = true
      },
    },
    async () => {
      nextCalled = true
    },
  )
  assert.equal(status, 303)
  assert.equal(headers.location, 'https://dsh.example.test/?token=generated-v2')
  assert.equal(ended, true)
  assert.equal(nextCalled, false)

  // Already authenticated (peer admitted) -> delegates to next()
  admitResult = { peer: { id: 'owner' } }
  status = undefined
  nextCalled = false
  await requestHandler(
    req({ headers: { host: 'dsh.example.test', 'x-forwarded-proto': 'https' } }),
    { writeHead(s) { status = s }, end() {} },
    async () => {
      nextCalled = true
    },
  )
  assert.equal(status, undefined)
  assert.equal(nextCalled, true)

  // Source rejected (403) -> delegates to next() without auto-auth
  admitResult = { rejection: 403 }
  status = undefined
  nextCalled = false
  await requestHandler(
    req({ headers: { host: 'dsh.example.test', 'x-forwarded-proto': 'https' } }),
    { writeHead(s) { status = s }, end() {} },
    async () => {
      nextCalled = true
    },
  )
  assert.equal(status, undefined)
  assert.equal(nextCalled, true)
})
