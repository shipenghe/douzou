// A right-click entry point for media whose page suppresses native menus.
// Registered only on webpages the user has already authorized.
;(async () => {
  if (globalThis.MediaSaverI18n) await globalThis.MediaSaverI18n.ready
  const t = (value) => globalThis.MediaSaverI18n?.text(value) ?? value
  globalThis.__mediaSaverHoverVideoCleanup?.()
  let media = null
  let mediaControl = null
  let selectedUrl = null
  let lastPointer = null
  let stopped = false
  let serial = 0
  let entryAvailable = false
  let stateCheckedAt = 0
  let stateRequest = null
  let busy = false
  let iconFailed = false
  let statusTimer
  let selectionTimer
  let idleTimer
  let pendingTimer
  let noticeMessage = ''

  const host = document.createElement('div')
  host.style.cssText =
    'position:fixed;z-index:2147483647;display:none;pointer-events:auto;'
  host.style.display = 'none'
  const shadow = host.attachShadow({ mode: 'closed' })
  const style = document.createElement('style')
  style.textContent = `
    :host { all: initial; }
    button { all: initial; box-sizing: border-box; display: grid; place-items: center;
      width: 36px; height: 36px; border: 1px solid #ffffff55; border-radius: 12px;
      background: #242326; color: white; box-shadow: 0 3px 12px #0006;
      font: 700 22px system-ui, sans-serif; cursor: pointer; }
    button:hover { background: #39363b; }
    button:focus-visible { outline: 2px solid #ff9f89; outline-offset: 2px; }
    button:disabled { cursor: wait; opacity: .8; }
    button img { width: 25px; height: 25px; display: block; }
    .notice { position: absolute; top: 43px; right: 0; width: max-content;
      max-width: 240px; padding: 7px 10px; border-radius: 9px;
      background: #242326; color: white; font: 12px/1.4 system-ui, sans-serif;
      box-shadow: 0 3px 12px #0004; overflow-wrap: anywhere; }
    .notice[hidden] { display: none; }
  `
  const button = document.createElement('button')
  button.type = 'button'
  button.title = t('下载到本机')
  button.setAttribute('aria-label', t('下载素材到本机'))
  // Embedded package icon keeps the hover action self-contained on strict pages.
  const icon = document.createElement('img')
  icon.alt = ''
  icon.addEventListener('error', () => {
    iconFailed = true
    if (!busy) button.textContent = '↓'
  })
  icon.src = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAAXNSR0IArs4c6QAAApBJREFUWIXNVz+I01AY/30vjVd6ilwavclF4mVqdrn1brmDUnC7buLQTUSEjo5KBxEOcTi4qbsU7NS5m0u6mDR26SRYpJwthGCfg5c0TV/SpNR6v+nxvpfv9/u+fN/7QwhB07Qd4tJzDlSIuME5drEBEGHCOZkEfOL0+73jOG5g8wcHDw9OZoSPAB5sgjQBQ8ZRswd2OxBwTf75HxMvgHGc2gO7TZqm7YCz/hYij2IImj2Sinv3XgJ4smVyALhLYFc5DlREVtnQUTgrB2Mf02YLXs+CZ1rLHt+8WljrmRa8nhV8FwUHKrnral9AoVpGoVoWyi5UyxjXG0LBYfLonEg0ETdY1lbzzLkj2dADoZ5pCaMMhJ8tB8Q5dnOixXJpHsmPk2dih6Es+dFNm60lEWr7IjEgJhQQSeUqhAXHronxKRSwTdxMAX6RJRVVWqzyJSzCcb0B2dCFvZ4Vvq84xP6CdcjjiMKtG4UwA3HwW0qUznBbjuuN1AGkFhCOrlAtLxBEd025lP73pe6CaBqT0p2leDO14arUeqYlPCc2JiBJxDrkACApSvG1yCAbOvJHhwABs++jBZvb6UIu6ZD21URy2dBx58VTSPtqcCynFqBcvoVs6JDuq3A73SV7eC4u8vzRIfLHh5ANPdtGlBarii3NIXUzzwKEdsKsR3MYab7N/X00LN+KvJ4VOFDbF5m35ug9UgQiTHKckwnwx1HjtNmCXJrf6dbNRNLGxDmZUlFRiwCORQv8Sl+H3DMtuJ0ufr27jF1DoPP//jBhjuO4jKO2ZXIwjprjOC4DAHtgtxnHKYDhFriH/rsQACR/dvRz1FeKex8I7Aqg20RQANzaBCMRJgB9IdA5aFbtf+t/9W1/AHd0IyDQKCW2AAAAAElFTkSuQmCC'
  button.append(icon)
  const notice = document.createElement('div')
  notice.className = 'notice'
  notice.hidden = true
  notice.setAttribute('role', 'status')
  notice.setAttribute('aria-live', 'polite')
  shadow.append(style, button, notice)
  document.documentElement.append(host)

  function visibleAt(element, x, y, audio = element?.tagName === 'AUDIO') {
    if (!element?.isConnected) return false
    const rect = element.getBoundingClientRect()
    if (
      rect.width < 80 ||
      rect.height < (audio ? 18 : 60) ||
      x < rect.left ||
      x >= rect.right ||
      y < rect.top ||
      y >= rect.bottom
    )
      return false
    for (
      let node = element;
      node instanceof Element;
      node = node.parentElement
    ) {
      const computed = getComputedStyle(node)
      if (
        computed.display === 'none' ||
        computed.visibility === 'hidden' ||
        computed.visibility === 'collapse' ||
        Number(computed.opacity) === 0
      )
        return false
    }
    return true
  }

  function isMedia(element) {
    return (
      element instanceof HTMLImageElement ||
      element instanceof HTMLVideoElement ||
      element?.tagName === 'AUDIO'
    )
  }
  function sendLabel(element) {
    if (element?.tagName === 'AUDIO') return '下载音频到本机'
    return element instanceof HTMLImageElement
      ? '下载图片到本机'
      : '下载视频到本机'
  }
  function opaqueBackdrop(style) {
    const background = style.backgroundImage
    let opacity = 0
    if (background && background !== 'none') {
      // Pexels covers each photo with a translucent gradient. Only accept
      // computed gradients with explicit alpha colors; image URLs and unknown
      // paint functions remain blockers rather than selecting through them.
      const functions = [...background.matchAll(/([\w-]+)\(/g)].map(
        (match) => match[1]
      )
      const gradients = functions.filter((name) =>
        /^(?:repeating-)?(?:linear|radial|conic)-gradient$/.test(name)
      ).length
      const colors = [...background.matchAll(/rgba\([^()]*,\s*([\d.]+)\s*\)/g)]
      if (
        !gradients ||
        !colors.length ||
        functions.length !== gradients + colors.length
      )
        return true
      const maxAlpha = Math.max(...colors.map((match) => Number(match[1])))
      // Use the most opaque stop as a bound for every layer. Stacked gradients
      // can hide an image even when each individual gradient is translucent.
      opacity = 1 - (1 - maxAlpha) ** gradients
    }
    const color = style.backgroundColor
    if (color && color !== 'transparent') {
      const rgba = color.match(/^rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\s*\)$/i)
      if (rgba) opacity = 1 - (1 - opacity) * (1 - Number(rgba[1]))
      else return true
    }
    return opacity >= 0.95
  }
  function resolveMedia(candidates, x, y) {
    if (candidates.size === 1) return [...candidates][0]
    if (candidates.size !== 2) return null
    const video = [...candidates].find(
      (node) => node instanceof HTMLVideoElement
    )
    const image = [...candidates].find(
      (node) => node instanceof HTMLImageElement
    )
    // Video cards can retain their poster image beneath the playing preview.
    // Require a decoded frame, the same parent and bounds, and an actual hit
    // stack proving the video is painted above that image. Other overlaps are
    // still ambiguous; DOM order alone cannot identify the requested media.
    if (
      !video ||
      !image ||
      video.parentElement !== image.parentElement ||
      video.readyState < 2 ||
      !video.videoWidth ||
      !video.videoHeight ||
      Number(getComputedStyle(video).opacity) !== 1
    )
      return null
    const videoRect = video.getBoundingClientRect()
    const imageRect = image.getBoundingClientRect()
    if (
      ['left', 'top', 'right', 'bottom'].some(
        (edge) => Math.abs(videoRect[edge] - imageRect[edge]) > 1
      )
    )
      return null
    const root = video.getRootNode?.() || document
    const stack = root.elementsFromPoint?.(x, y) || []
    const videoIndex = stack.indexOf(video)
    return videoIndex >= 0 && stack.indexOf(image) > videoIndex ? video : null
  }
  function findMedia(event) {
    const { clientX: x, clientY: y } = event
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null
    const path = event.composedPath?.() || [event.target]
    for (const node of path) {
      if (isMedia(node) && visibleAt(node, x, y)) return { element: node }
    }
    const origin = path.find((node) => node instanceof Element)
    if (!origin) return null
    const player = globalThis.__mediaSaverMediaFallback?.audioPlayer?.(origin)
    if (player && visibleAt(player.anchor, x, y, true)) return player
    const dialog = origin.closest(
      'dialog, [role="dialog"], [aria-modal="true"]'
    )
    const candidates = new Set()
    function blockedByOpaqueLayer(media, common) {
      for (
        let layer = origin;
        layer instanceof Element && layer !== common;
        layer = layer.parentElement
      ) {
        if (layer.contains(media)) continue
        if (opaqueBackdrop(getComputedStyle(layer))) return true
      }
      return false
    }
    let scope = origin
    for (let depth = 0; scope instanceof Element && depth <= 3; depth++) {
      if (scope === document.body || scope === document.documentElement) break
      const rect = scope.getBoundingClientRect()
      // Never scan a feed-sized ancestor on every pointer movement.
      if (rect.width * rect.height > innerWidth * innerHeight * 4) break
      if (candidates.size) {
        const found = [...candidates][0].getBoundingClientRect()
        if (rect.width * rect.height > found.width * found.height * 4) break
      }
      for (const item of scope.querySelectorAll('img, video, audio')) {
        if (!isMedia(item) || !visibleAt(item, x, y)) continue
        // Unstarted previews can leave an empty video element over the cover.
        if (
          !(item instanceof HTMLImageElement) &&
          !(item.currentSrc || item.src)
        )
          continue
        if (dialog && !dialog.contains(item)) continue
        if (blockedByOpaqueLayer(item, scope)) continue
        const bounds = item.getBoundingClientRect()
        // Do not select media through a page-wide overlay or unrelated dialog.
        if (rect.width * rect.height > bounds.width * bounds.height * 4)
          continue
        candidates.add(item)
        if (candidates.size > 2) return null
      }
      scope = scope.parentElement
    }
    const element = resolveMedia(candidates, x, y)
    return element ? { element } : null
  }

  function hide() {
    serial++
    media = null
    mediaControl = null
    selectedUrl = null
    host.style.display = 'none'
    notice.hidden = true
    clearTimeout(statusTimer)
    clearTimeout(selectionTimer)
    clearTimeout(idleTimer)
  }
  function place(element, audio = element.tagName === 'AUDIO') {
    // A modal dialog makes unrelated document elements inert. Keep the entry
    // with the selected media's modal, and move it back for ordinary pages.
    const container =
      element.closest('dialog[open]') || document.documentElement
    if (host.parentElement !== container) container.append(host)
    const rect = element.getBoundingClientRect()
    if (
      rect.right <= 0 ||
      rect.bottom <= 0 ||
      rect.left >= innerWidth ||
      rect.top >= innerHeight
    ) {
      hide()
      return
    }
    const right = Math.min(rect.right, innerWidth) - 8
    const above = audio && rect.top >= 44
    const top = above ? rect.top - 44 : Math.max(rect.top, 0) + (audio ? 0 : 8)
    if (
      right - 36 < Math.max(rect.left, 0) ||
      top + 36 > (audio ? innerHeight : Math.min(rect.bottom, innerHeight))
    ) {
      hide()
      return
    }
    host.style.left = `${Math.round(right - 36)}px`
    host.style.top = `${Math.round(top)}px`
    host.style.display = 'block'
  }
  async function entryAllowed(fresh = false) {
    if (fresh && stateRequest) await stateRequest
    if (!fresh && Date.now() - stateCheckedAt < 1000) return entryAvailable
    if (!stateRequest) {
      stateRequest = chrome.runtime
        .sendMessage({ kind: 'HOVER_MEDIA_STATE' })
        .then((value) => {
          if (value?.ok === true && value.enabled === false) {
            stop()
            return false
          }
          entryAvailable =
            value?.ok === true && value.canShow === true
          stateCheckedAt = Date.now()
          return entryAvailable
        })
        .catch(() => {
          entryAvailable = false
          stateCheckedAt = Date.now()
          return false
        })
        .finally(() => {
          stateRequest = null
        })
    }
    return stateRequest
  }
  async function contextmenu(event) {
    if (stopped || busy || !event.isTrusted) return
    if ((event.composedPath?.() || []).includes(host)) return
    lastPointer = { x: event.clientX, y: event.clientY }
    const hit = findMedia(event)
    if (!hit) {
      hide()
      return
    }
    const { element: candidate, control = null } = hit
    const candidateUrl = candidate.currentSrc || candidate.src
    const generation = ++serial
    const allowed = await entryAllowed(true)
    if (generation !== serial || stopped) return
    if (!allowed) return hide()
    media = candidate
    mediaControl = control
    selectedUrl = candidateUrl
    const anchor = selectionAnchor()
    const audio = candidate.tagName === 'AUDIO'
    if (!visibleAt(anchor, event.clientX, event.clientY, audio)) return hide()
    button.disabled = false
    button.title = t('下载到本机')
    button.setAttribute('aria-label', t(sendLabel(candidate)))
    place(anchor, audio)
    watchSelection()
    clearTimeout(idleTimer)
    idleTimer = setTimeout(hide, 8000)
  }
  function selectionAnchor() {
    if (!media?.isConnected || (media.currentSrc || media.src) !== selectedUrl)
      return null
    if (!mediaControl) return media
    const player = globalThis.__mediaSaverMediaFallback.audioPlayer(mediaControl)
    return player?.element === media ? player.anchor : null
  }
  function updatePosition() {
    // Keep the in-flight feedback anchored even when playback swaps its source.
    if (busy) return
    if (!media) return
    const anchor = selectionAnchor()
    const audio = media.tagName === 'AUDIO'
    if (!lastPointer || !visibleAt(anchor, lastPointer.x, lastPointer.y, audio))
      hide()
    else place(anchor, audio)
  }
  function watchSelection() {
    clearTimeout(selectionTimer)
    if (!media || stopped) return
    selectionTimer = setTimeout(() => {
      updatePosition()
      watchSelection()
    }, 250)
  }
  function outside(event) {
    if ((event.composedPath?.() || []).includes(host)) return
    hide()
  }
  function keydown(event) {
    if (event.key === 'Escape') hide()
  }
  function say(value, pending = false) {
    if (stopped) return
    clearTimeout(idleTimer)
    if (
      !host.isConnected ||
      (host.parentElement?.tagName === 'DIALOG' && !host.parentElement.open)
    )
      document.documentElement.append(host)
    const text =
      typeof value === 'string' &&
      value.length <= 100 &&
      !/https?:\/\/|\btoken\b/i.test(value)
        ? value
        : '下载失败，请重试'
    noticeMessage = text
    notice.textContent = t(text)
    notice.hidden = false
    host.style.display = 'block'
    // Feedback must stay inside the visible viewport, including after a scroll.
    const left = parseFloat(host.style.left) || 8
    const top = parseFloat(host.style.top) || 8
    host.style.left = `${Math.max(8, Math.min(left, innerWidth - 44))}px`
    host.style.top = `${Math.max(8, Math.min(top, innerHeight - 100))}px`
    clearTimeout(statusTimer)
    if (!pending) statusTimer = setTimeout(hide, 6000)
  }
  function changedSelection() {
    media = null
    mediaControl = null
    selectedUrl = null
    clearTimeout(selectionTimer)
    clearTimeout(idleTimer)
    button.disabled = true
    say('素材已变化，请重新右键')
  }
  button.addEventListener('pointerdown', (event) => {
    if (event.isTrusted) event.stopPropagation()
  })
  async function sendSelectedMedia(event) {
    if (!event.isTrusted || busy) return
    event.preventDefault()
    event.stopPropagation()
    const selected = media
    if (!selectionAnchor()) return changedSelection()
    const url = selected.currentSrc || selected.src
    if (url !== selectedUrl) return changedSelection()
    const isData = typeof url === 'string' && /^data:/i.test(url)
    if (
      typeof url !== 'string' ||
      (!isData && url.length > 4096) ||
      !/^(https?:|blob:|data:)/i.test(url)
    ) {
      say('无法读取素材')
      return
    }
    const mediaKind =
      selected.tagName === 'AUDIO'
        ? 'audio'
        : selected instanceof HTMLImageElement
        ? 'image'
        : 'video'
    clearTimeout(idleTimer)
    clearTimeout(selectionTimer)
    busy = true
    button.disabled = true
    button.textContent = '…'
    button.setAttribute('aria-busy', 'true')
    say('正在准备…', true)
    pendingTimer = setTimeout(() => say('仍在处理中，请稍候', true), 10000)
    let temporaryUrl
    try {
      let transferUrl = url
      if (isData) {
        // Decode an inline resource locally. Never send its potentially huge
        // data URL through runtime messaging or request an external origin.
        const blob = await (await fetch(url)).blob()
        if (!blob.size || blob.size > 200 * 1024 * 1024)
          throw new Error('无法读取素材')
        temporaryUrl = URL.createObjectURL(blob)
        transferUrl = temporaryUrl
      }
      if (!selectionAnchor() || media !== selected || selectedUrl !== url)
        return changedSelection()
      if (mediaKind === 'image') globalThis.__mediaSaverSelectedImage = selected
      const source =
        mediaKind === 'image'
          ? { displayUrl: transferUrl }
          : mediaKind === 'video'
          ? {
              videoCandidates:
                globalThis.__mediaSaverVideoCandidates?.videoCandidates(
                  selected
                ) || [],
            }
          : {}
      const result = await chrome.runtime.sendMessage({
        kind: 'HOVER_MEDIA_SEND',
        url: transferUrl,
        mediaKind,
        ...source,
      })
      say(
        result?.ok
          ? result.message || '已保存到本机'
          : result?.error || '下载失败，请重试'
      )
    } catch {
      say('下载失败，请重试')
    } finally {
      clearTimeout(pendingTimer)
      if (temporaryUrl) URL.revokeObjectURL(temporaryUrl)
      busy = false
      button.disabled = !selectionAnchor()
      button.setAttribute('aria-busy', 'false')
      button.textContent = iconFailed ? '↓' : ''
      if (!iconFailed) button.append(icon)
    }
  }
  button.addEventListener('click', sendSelectedMedia)

  function captureButtonEvent(event) {
    if (
      stopped ||
      !event.isTrusted ||
      (typeof event.button === 'number' && event.button !== 0) ||
      !(event.composedPath?.() || []).includes(host)
    )
      return
    // Closed-shadow events are retargeted to the host. Limit interception to
    // the actual button rectangle; notice text and all webpage clicks pass on.
    const rect = button.getBoundingClientRect()
    const hit =
      event.clientX >= rect.left &&
      event.clientX < rect.right &&
      event.clientY >= rect.top &&
      event.clientY < rect.bottom
    const keyboard =
      event.type === 'click' &&
      event.detail === 0 &&
      shadow.activeElement === button
    if (!hit && !keyboard) return
    // Handle our control before document-level site handlers can consume the
    // first click to dismiss a custom context menu. A press alone never sends.
    event.stopImmediatePropagation()
    if (event.type === 'click') return sendSelectedMedia(event)
  }
  const buttonEvents = [
    'pointerdown',
    'mousedown',
    'pointerup',
    'mouseup',
    'click',
  ]
  for (const type of buttonEvents)
    window.addEventListener(type, captureButtonEvent, true)
  const unsubscribeLanguage = globalThis.MediaSaverI18n?.subscribe(() => {
    button.title = t('下载到本机')
    button.setAttribute('aria-label', t(sendLabel(media)))
    notice.textContent = t(noticeMessage)
  })
  function stop() {
    if (stopped) return
    stopped = true
    unsubscribeLanguage?.()
    hide()
    clearTimeout(pendingTimer)
    document.removeEventListener('contextmenu', contextmenu, true)
    document.removeEventListener('pointerdown', outside, true)
    document.removeEventListener('click', outside, true)
    document.removeEventListener('keydown', keydown, true)
    window.removeEventListener('scroll', updatePosition, true)
    window.removeEventListener('resize', updatePosition)
    window.removeEventListener('pagehide', stop)
    for (const type of buttonEvents)
      window.removeEventListener(type, captureButtonEvent, true)
    chrome.runtime.onMessage.removeListener(onMessage)
    host.remove()
    delete globalThis.__mediaSaverHoverVideoCleanup
  }
  function onMessage(message, sender, reply) {
    if (
      !['HOVER_MEDIA_STOP', 'HOVER_VIDEO_STOP'].includes(message?.kind) ||
      sender?.id !== chrome.runtime.id
    )
      return
    stop()
    reply({ ok: true })
  }
  chrome.runtime.onMessage.addListener(onMessage)
  document.addEventListener('contextmenu', contextmenu, true)
  document.addEventListener('pointerdown', outside, true)
  document.addEventListener('click', outside, true)
  document.addEventListener('keydown', keydown, true)
  window.addEventListener('scroll', updatePosition, true)
  window.addEventListener('resize', updatePosition)
  window.addEventListener('pagehide', stop, { once: true })
  globalThis.__mediaSaverHoverVideoCleanup = stop
  // A registration may run after its webpage permission has been revoked.
  void entryAllowed()
})()
