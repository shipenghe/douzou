# DouZou · v0.1.11

DouZou (兜走) is an independent Chrome / Edge extension that saves selected webpage images, video, and audio to the browser computer's configured download location. It requires no account or receiver page. The extension is currently available for local installation and is not listed in a browser store.

## Install

1. Open the [latest GitHub release](https://github.com/shipenghe/douzou/releases/latest) and download `DouZou-v0.1.11.zip` from Assets.
2. Extract the ZIP and keep the enclosed `DouZou` folder.
3. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge, enable Developer mode, choose **Load unpacked**, and select that folder.

## Save media

1. Right-click a webpage image, video, or audio player and choose **Save to computer**. If the website has its own context menu, click the DouZou icon shown near the media after right-clicking.
2. Or open the extension popup, choose **Pick media**, and click the media on the page. One activity card shows the selected item, download progress, completion, or failure.
3. If the media source needs additional site access, grant it from the popup and retry. The media may be served by a CDN on a different domain.
4. Find the completed file in the browser's download history or configured download location. Filenames have an extension matching the detected format. Success appears only when the browser reports that the download finished.

DouZou exports the displayed image as PNG when the page permits it. Direct file access supports JPEG, PNG, and static WebP. It converts a complete, validated static AVIF from an HTTP(S) source to PNG. Original GIF, animated WebP, and animated AVIF files are outside the supported formats. Audio is labeled as a full track or preview when that can be determined; video is labeled as a full file or clip. Listing previews may be lower resolution than the media page.

For custom players such as QQ Music, start playback and right-click the track information or progress bar, or use **Pick media** and click the playback bar. MP3, WAV, M4A, AAC, OGG, and FLAC are supported. QQ Music prefers a usable native source and can fall back to loaded, complete audio that matches the current track and trial status. Trial pages may only provide the loaded preview.

## Settings and updates

Choose **Follow browser**, **简体中文**, or **English** in Settings. The language applies to the popup, page entry, and context menu. **Prepare video automatically** is on by default; turning it off still allows manual selection. Previously opened pages may need a refresh after changing this setting.

Opening the popup or Settings checks GitHub for the latest stable release. When an update is available, the popup's Settings button shows a red dot and Settings shows an update link. The link opens the release notes and downloads the ZIP.

Extract the new ZIP and copy the files into the existing extension folder at the same path. Click **Reload** on the browser's extensions page. If you installed a local test build, update manually once to enable GitHub checks from Settings.

To find the existing folder, choose **View extension details and installation folder** in Settings. Select the folder path shown on the browser’s extension details page to reveal it in your file manager.

## Limits

- The extension identifies `img`, `video`, and `audio` elements. It can also select images under some gallery overlays, nested players, and hidden audio. CSS background images, canvas drawings, and inaccessible cross-origin iframe players are outside the selection scope.
- It tries to save a complete video file first, including fragmented MP4 files whose duration can be verified. For supported non-encrypted fMP4 playback, it can export a continuous clip from the prepared interval shared by the audio and video. Some WebM streams, encrypted media, and protected sources remain unsupported.
- Media acquisition is limited to 200 MiB per item. Automatic segmented capture is limited to 64 MiB per page and four player pages at once. Large files, navigation, or browser task interruption may fail.
- The extension declares HTTP(S) page access to prepare video before playback. It downloads a selected item only after you choose to save it. You can restrict site access in browser extension settings.

## Develop

Node.js 20 or newer is required. Run in this directory:

```sh
npm ci
npm test
npm run package
```

`npm run package` builds the extension and creates `dist/DouZou-v0.1.11.zip`. To debug from source, run `npm run build` to generate language catalogs and the video remux bundle, then load the project root. The committed fixture in `fixtures/` makes FFmpeg optional for regular tests. The ZIP contains only runtime files, instructions, and third-party licenses.

Attach the matching ZIP to the [DouZou GitHub release](https://github.com/shipenghe/douzou/releases), for example `DouZou-v0.1.11.zip` for `v0.1.11`.

中文说明：[README.md](README.md).
