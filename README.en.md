# Media Saver · v0.1.0

Media Saver is an independent Chrome / Edge extension that saves selected webpage images, video, and audio to the browser computer's configured download location. It requires no account or receiver page. The extension is currently installed locally and is not listed in a browser store.

## Install

Node.js 20 or newer is required. Run in this directory:

```sh
npm ci
npm run package
```

Extract `dist/Media-Saver-v0.1.0.zip` and keep the enclosed `Media-Saver` folder. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge, enable Developer mode, choose **Load unpacked**, and select that folder. For development, you can also run `npm run build` and load this project root directly.

## Save media

1. Right-click a webpage image, video, or audio player and choose **Save to computer**. If the website has its own context menu, click the download icon shown near the media after right-clicking.
2. Or open the extension popup, choose **Pick media**, and click the media on the page. One activity card shows the selected item, download progress, completion, or failure.
3. If the media source needs additional site access, grant it from the popup and retry. The media may be served by a CDN on a different domain.
4. Find the completed file in the browser's download history or configured download location. Filenames have an extension matching the detected format. Success appears only when the browser reports that the download finished.

An image may be exported from the currently displayed webpage frame as PNG, so its original format, animation, and metadata may not survive. Audio is labeled as a full track or preview when that can be determined; video is labeled as a full file or clip. Listing previews may be lower resolution than the media page.

For custom players such as QQ Music, start playback and right-click the track information or progress bar, or use **Pick media** and click the playback bar. MP3, WAV, M4A, AAC, OGG, and FLAC are supported. Trial pages may only provide the loaded preview.

## Settings and updates

Choose **Follow browser**, **简体中文**, or **English** in Settings. The language applies to the popup, page entry, and context menu. **Prepare video automatically** is on by default; turning it off still allows manual selection. Previously opened pages may need a refresh after changing this setting.

The popup and Settings retain GitHub release checks and the ZIP update entry. **This new local project has no release repository configured yet, so no update link is shown.** When publishing, set `homepage_url` in `manifest.json` to the real `https://github.com/<owner>/<repo>` URL and upload `Media-Saver-v0.1.0.zip` for a stable tag such as `v0.1.0`. The extension will then check that repository's latest stable release. To install an update, extract and replace the extension files, then reload the extension.

## Limits

- The extension identifies `img`, `video`, and `audio` elements and some custom players. It does not select CSS background images, canvas drawings, or inaccessible cross-origin iframe players.
- It tries to save a complete video file first. Segmented video capture saves only prepared non-encrypted fMP4 clips. Some players, WebM segments, encrypted media, and protected sources are unsupported.
- Media acquisition is limited to 200 MiB per item. Automatic segmented capture is limited to 64 MiB per page and four player pages at once. Large files, navigation, or browser task interruption may fail.
- The extension declares HTTP(S) page access to prepare video before playback. It downloads a selected item only after you choose to save it. You can restrict site access in browser extension settings.

## Develop

```sh
npm test
npm run build
npm run package
```

The build creates local language catalogs and the video remux bundle. The package contains only runtime files, instructions, and third-party notices. The generated fixture in `fixtures/` makes FFmpeg optional for regular tests. See `mseRemux.LICENSE.txt` and `mseRemux.NOTICE.md` for the Mediabunny license and notice.

中文说明：[README.md](README.md).
