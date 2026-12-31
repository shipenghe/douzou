;(() => {
  // Repository IDs survive username changes and reassignment of the old name.
  const repositoryId = 1465077490
  const latestReleaseUrl = `https://api.github.com/repositories/${repositoryId}/releases/latest`
  const cacheKey = `douzouReleaseCheck:${repositoryId}`
  const popupCacheTtl = 5 * 60 * 1000
  const zipName = (tag) => `DouZou-${tag}.zip`
  let pendingCheck

  function releaseLinks(owner, tag) {
    if (
      typeof owner !== 'string' ||
      !/^[A-Za-z0-9-]+$/.test(owner) ||
      typeof tag !== 'string' ||
      !/^v\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(tag)
    )
      return null
    const releasesUrl = `https://github.com/${owner}/douzou/releases`
    return {
      version: tag.slice(1),
      downloadUrl: `${releasesUrl}/download/${tag}/${zipName(tag)}`,
      releaseUrl: `${releasesUrl}/tag/${tag}`,
    }
  }

  async function fetchAndCacheRelease() {
    const response = await fetch(latestReleaseUrl, {
      credentials: 'omit',
      cache: 'no-cache',
      redirect: 'error',
    })
    if (!response.ok) return null
    const {
      tag_name: tag,
      html_url: page,
      draft,
      prerelease,
      assets,
    } = await response.json()
    if (draft !== false || prerelease !== false || typeof page !== 'string')
      return null

    const owner = /^https:\/\/github\.com\/([^/]+)\//.exec(page)?.[1]
    const release = releaseLinks(owner, tag)
    if (
      !release ||
      page !== release.releaseUrl ||
      !Array.isArray(assets) ||
      !assets.some(
        (asset) =>
          asset?.name === zipName(tag) &&
          asset.state === 'uploaded' &&
          asset.browser_download_url === release.downloadUrl
      )
    )
      return null

    await chrome.storage.local
      .set({ [cacheKey]: { owner, tag, checkedAt: Date.now() } })
      .catch(() => {})
    return release
  }

  async function readRelease(recheck) {
    if (!recheck && !pendingCheck) {
      const saved = await chrome.storage.local.get(cacheKey).catch(() => ({}))
      const cached = saved[cacheKey]
      const age = Date.now() - cached?.checkedAt
      if (!pendingCheck && age >= 0 && age < popupCacheTtl) {
        const release = releaseLinks(cached.owner, cached.tag)
        if (release) return release
      }
    }
    pendingCheck ||= fetchAndCacheRelease()
      .catch(() => null)
      .finally(() => {
        pendingCheck = undefined
      })
    return pendingCheck
  }

  function isNewer(latestVersion, installedVersion) {
    const installed = installedVersion.split('.').map(Number)
    for (const [index, part] of latestVersion.split('.').entries()) {
      const difference = Number(part) - (installed[index] ?? 0)
      if (difference) return difference > 0
    }
    return false
  }

  globalThis.checkMediaSaverRelease = async (recheck = false) => {
    const release = await readRelease(recheck)
    if (!release) return null
    return {
      ...release,
      available: isNewer(release.version, chrome.runtime.getManifest().version),
    }
  }
})()
