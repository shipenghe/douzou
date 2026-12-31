import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import vm from 'node:vm'

const source = await readFile(
  new URL('./releaseUpdates.js', import.meta.url),
  'utf8'
)
const repository = 'original-owner/douzou'
const latestReleaseUrl =
  'https://api.github.com/repositories/1465077490/releases/latest'
const cacheKey = 'douzouReleaseCheck:1465077490'
const minute = 60 * 1000

function release(version, nameOfRepository = repository) {
  const tag = `v${version}`
  const name = `DouZou-${tag}.zip`
  return {
    tag_name: tag,
    html_url: `https://github.com/${nameOfRepository}/releases/tag/${tag}`,
    draft: false,
    prerelease: false,
    assets: [
      {
        name,
        state: 'uploaded',
        browser_download_url: `https://github.com/${nameOfRepository}/releases/download/${tag}/${name}`,
      },
    ],
  }
}

function fixture(version, remote, storage = {}) {
  const requests = []
  let now = 0
  let installed = version
  const chrome = {
    runtime: {
      getManifest: () => ({
        version: installed,
        homepage_url: 'https://github.com/unrelated/douzou',
      }),
    },
    storage: {
      local: {
        get: async () => storage,
        set: async (data) => Object.assign(storage, data),
      },
    },
  }
  function startWorker() {
    const context = vm.createContext({
      chrome,
      Date: { now: () => now },
      async fetch(url, options) {
        requests.push({ url, options })
        const result = typeof remote === 'function' ? remote(url) : remote
        if (result instanceof Error) throw result
        return result?.ok === false
          ? { ok: false }
          : { ok: true, json: async () => result }
      },
    })
    vm.runInContext(source, context)
    return context.checkMediaSaverRelease
  }
  return {
    check: startWorker(),
    startWorker,
    requests,
    advance: (milliseconds) => {
      now += milliseconds
    },
    publish: (value) => {
      remote = value
    },
    install: (value) => {
      installed = value
    },
  }
}

test('concurrent surfaces share the check and the cache survives worker restart and extension update', async () => {
  const remote = release('1.0.14')
  const f = fixture('1.0.9', remote)
  const [popup, options] = await Promise.all([f.check(), f.check(true)])
  for (const result of [popup, options]) {
    assert.equal(result.available, true)
    assert.equal(result.version, '1.0.14')
    assert.equal(result.downloadUrl, remote.assets[0].browser_download_url)
    assert.equal(
      result.releaseUrl,
      `https://github.com/${repository}/releases/tag/v1.0.14`
    )
  }
  assert.equal(f.requests.length, 1)
  assert.equal(f.requests[0].url, latestReleaseUrl)
  assert.equal(f.requests[0].options.redirect, 'error')
  assert.equal(f.requests[0].options.credentials, 'omit')
  assert.equal(f.requests[0].options.cache, 'no-cache')
  assert.equal(f.requests[0].options.signal, undefined)

  f.advance(minute)
  f.install('1.0.14')
  const reopened = f.startWorker()
  assert.equal((await reopened()).available, false)
  assert.equal((await reopened()).releaseUrl, popup.releaseUrl)
  assert.equal(f.requests.length, 1)
  f.install('1.0.15')
  assert.equal((await reopened()).available, false)

  f.advance(4 * minute)
  f.publish(release('1.1.0'))
  assert.equal((await reopened()).available, true)
  assert.equal(f.requests.length, 2)
})

test('opening settings rechecks a cached Latest result and refreshes the popup cache', async () => {
  const f = fixture('1.0.16', release('1.0.16'))
  assert.equal((await f.check()).available, false)

  f.publish(release('1.0.17'))
  assert.equal((await f.check()).version, '1.0.16')
  assert.equal(f.requests.length, 1)
  const [settings, popup] = await Promise.all([f.check(true), f.check()])
  assert.equal(settings.version, '1.0.17')
  assert.equal(settings.available, true)
  assert.equal(popup.version, '1.0.17')
  assert.equal((await f.check()).version, '1.0.17')
  assert.equal(f.requests.length, 2)
})

test('settings follow a renamed owner and refresh both links even for the same tag', async () => {
  const f = fixture('1.0.9', release('1.0.10'))
  assert.equal((await f.check()).releaseUrl, release('1.0.10').html_url)
  const renamed = release('1.0.10', 'New-Owner42/douzou')
  f.publish(renamed)
  const updated = await f.check(true)
  assert.equal(updated.available, true)
  assert.equal(updated.releaseUrl, renamed.html_url)
  assert.equal(updated.downloadUrl, renamed.assets[0].browser_download_url)
  assert.equal((await f.startWorker()()).downloadUrl, updated.downloadUrl)
  assert.deepEqual(
    f.requests.map(({ url }) => url),
    [latestReleaseUrl, latestReleaseUrl]
  )
})

test('ignore legacy owner-based caches and invalid cached paths or timestamps', async () => {
  const legacy = release('9.9.9')
  const old = {
    checkedAt: 0,
    release: {
      version: '9.9.9',
      releaseUrl: legacy.html_url,
      downloadUrl: legacy.assets[0].browser_download_url,
    },
  }
  const remote = release('1.0.41', 'renamed/douzou')
  for (const cached of [
    undefined,
    { owner: 'fake/extra', tag: 'v9.9.9', checkedAt: 0 },
    { owner: 'fake', tag: 'v9.9.9/../other', checkedAt: 0 },
    { owner: 'fake', tag: 'v9.9.9', checkedAt: minute },
  ]) {
    const f = fixture('1.0.40', remote, {
      [`douzouReleaseCheck:${repository}`]: old,
      [cacheKey]: cached,
    })
    assert.equal(
      (await f.check()).downloadUrl,
      remote.assets[0].browser_download_url
    )
    assert.equal(f.requests.length, 1)
  }
})

test('do not fall back to a username on HTTP failure or load an old release from settings', async () => {
  const f = fixture('1.0.9', release('1.0.10'))
  await f.check()
  f.publish({ ok: false })
  assert.equal(await f.check(true), null)
  assert.deepEqual(
    f.requests.map(({ url }) => url),
    [latestReleaseUrl, latestReleaseUrl]
  )
})

test('release page and ZIP must agree on the GitHub host, owner, repository, tag and exact filename', async () => {
  const candidate = release('1.0.15')
  const asset = candidate.assets[0]
  const wrongName = asset.name.toLowerCase()
  for (const remote of [
    { ...candidate, html_url: undefined },
    {
      ...candidate,
      html_url: candidate.html_url.replace(
        'github.com',
        'github.com.example.net'
      ),
    },
    { ...candidate, html_url: candidate.html_url + '?v=1' },
    { ...candidate, html_url: release('1.0.16').html_url },
    { ...candidate, html_url: release('1.0.15', 'renamed/douzou').html_url },
    { ...candidate, assets: release('1.0.15', 'renamed/douzou').assets },
    { ...candidate, assets: release('1.0.16').assets },
    {
      ...candidate,
      assets: [
        {
          ...asset,
          name: wrongName,
          browser_download_url: asset.browser_download_url.replace(
            asset.name,
            wrongName
          ),
        },
      ],
    },
    {
      ...candidate,
      assets: [
        {
          ...asset,
          browser_download_url: asset.browser_download_url + '?redirect=1',
        },
      ],
    },
    release('1.0.15', 'original-owner/legacy'),
    release('1.0.15', '../douzou'),
    release('1.0.15', 'github.com@other.example/douzou'),
  ]) {
    const f = fixture('1.0.14', remote)
    assert.equal(await f.check(), null)
  }
})

test('drafts, prereleases, and untrusted or missing ZIPs do not trigger updates', async () => {
  const candidate = release('1.0.15')
  for (const remote of [
    { ...candidate, draft: true },
    { ...candidate, prerelease: true },
    { ...candidate, tag_name: 'v1.0.15-beta' },
    { ...candidate, assets: [] },
    { ...candidate, assets: [{ ...candidate.assets[0], state: 'new' }] },
    {
      ...candidate,
      assets: [
        {
          ...candidate.assets[0],
          browser_download_url: 'https://example.com/update.zip',
        },
      ],
    },
  ]) {
    const f = fixture('1.0.14', remote)
    assert.equal(await f.check(), null)
  }
})

test('older cache entries do not block a fresh check after upgrading', async () => {
  const oldCache = {
    [`douzouReleaseCheck:${repository}`]: {
      release: { version: '1.0.14', downloadUrl: '' },
      expiresAt: 240 * minute,
    },
  }
  const f = fixture('1.0.14', new Error('offline'), oldCache)
  assert.equal(await f.check(), null)
  assert.equal(f.requests.length, 1)
  f.publish(release('1.0.15'))
  assert.equal((await f.check()).available, true)
  assert.equal(f.requests.length, 2)
})
