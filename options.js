;(() => {
  const i18n = globalThis.MediaSaverI18n
  const select = document.getElementById('language')
  const panel = document.getElementById('settings')
  const status = document.getElementById('status')
  const version = document.getElementById('installed-version')
  const versionDetail = document.getElementById('version-detail')
  const updateLink = document.getElementById('update-link')
  const latestBadge = document.getElementById('latest-badge')
  const detailsButton = document.getElementById('open-extension-details')
  let statusKey = ''
  let release
  const installedVersion = chrome.runtime.getManifest().version
  version.textContent = `v${installedVersion}`

  function renderVersion() {
    const latest = release ? `v${release.version}` : ''
    const latestLabel = latest
      ? `${i18n.message('latestRelease')} ${latest}`
      : ''
    version.title = latestLabel
    versionDetail.textContent =
      release === null
        ? i18n.message('updateCheckUnavailable')
        : release?.version !== installedVersion
        ? latestLabel
        : ''
    versionDetail.hidden = !versionDetail.textContent
    latestBadge.hidden = release?.version !== installedVersion
    updateLink.hidden = !release?.available
    if (release?.available) {
      updateLink.href = release.downloadUrl
      updateLink.title = `${i18n.message('downloadUpdate')} ${latest}`
      updateLink.setAttribute('aria-label', updateLink.title)
    }
  }

  function render() {
    i18n.applyDOM()
    select.value = i18n.preference()
    status.textContent = i18n.message(statusKey)
    renderVersion()
  }
  i18n.subscribe(render)
  updateLink.addEventListener('click', () => {
    if (release?.available && release.releaseUrl)
      void chrome.tabs.create({ url: release.releaseUrl }).catch(() => {})
  })
  detailsButton.addEventListener('click', async () => {
    if (statusKey === 'extensionDetailsOpenFailed') {
      statusKey = ''
      status.textContent = ''
    }
    const browser = navigator.userAgent.includes('Edg/') ? 'edge' : 'chrome'
    try {
      await chrome.tabs.create({
        url: `${browser}://extensions/?id=${chrome.runtime.id}`,
      })
    } catch {
      statusKey = 'extensionDetailsOpenFailed'
      status.dataset.kind = 'error'
      render()
    }
  })
  select.addEventListener('change', async () => {
    select.disabled = true
    statusKey = ''
    status.textContent = ''
    try {
      await i18n.setPreference(select.value)
      statusKey = 'text_bd03c0aad701'
      status.dataset.kind = 'success'
    } catch {
      statusKey = 'text_22800e64b52c'
      status.dataset.kind = 'error'
    } finally {
      render()
      select.disabled = false
    }
  })
  void i18n.ready.then(() => {
    render()
    select.disabled = false
    panel.hidden = false
    panel.setAttribute('aria-busy', 'false')
  })
  void chrome.runtime
    .sendMessage({ kind: 'CHECK_EXTENSION_UPDATE' })
    .then(
      (result) => {
        release = result?.ok ? result.release : null
      },
      () => {
        release = null
      }
    )
    .then(() => i18n.ready)
    .then(renderVersion)
})()
