# DouZou · v0.1.13

[简体中文](README.md)

Save images, video, and audio from webpages to your computer. DouZou works with desktop Chrome and Edge and requires no sign-in.

**[Download the latest release](https://github.com/shipenghe/douzou/releases/latest)**

## Install

1. Open the release page above and download the `DouZou-v*.zip` installer under **Assets**. GitHub lists the repository snapshot separately as **Source code (zip)**.
2. Extract the ZIP and keep the enclosed `DouZou` folder in a permanent location. You should see `manifest.json` directly inside it.
3. Enter `chrome://extensions` in Chrome or `edge://extensions` in Edge. Turn on **Developer mode**, click **Load unpacked**, and select the extracted `DouZou` folder.
4. Open the extensions menu in the browser toolbar and pin **DouZou** for quick access to the popup.

## Save media

1. On a webpage, right-click an image, video, or audio player and choose **Save to computer**. If the site intercepts the browser menu, click the DouZou icon that appears near the media.
2. You can also open DouZou from the toolbar, choose **Choose media**, click the item on the page, then return to the popup and choose **Download to computer**. If prompted for access to the media source, grant it and retry.
3. When the popup shows **Downloaded**, find the file in the browser’s download history or configured download folder.

For **audio**, start playback before selecting it. In the QQ Music web player, right-click the track information or progress bar, or use **Choose media** and select the playback bar. Trial pages may only provide a preview.

For **video**, select the player on its playback page. DouZou tries to save the full file and can fall back to a prepared clip on supported segmented players. **Auto-prepare video** is on by default. After installing DouZou or enabling this setting, refresh any open playback page and let the video play for a while before saving.

## Update

Starting with v0.1.13, the extension checks for updates using the GitHub repository ID. If an older version stops finding updates after the publisher changes their username, use the download link above to update manually once.

Open Settings and click **Update** next to the version, or download the ZIP from the [latest GitHub release](https://github.com/shipenghe/douzou/releases/latest). Extract it, copy the files inside the new `DouZou` folder over those in your existing extension folder, and click **Reload** on the browser’s extensions page. Keeping the same folder path preserves the extension ID and settings.

If you cannot find the folder, choose **View extension details and installation folder** in Settings. Settings also lets you follow the browser language or choose Simplified Chinese or English.

## Supported media and troubleshooting

- **Images** usually save as a PNG of the displayed frame. When DouZou fetches the original file, it supports JPEG, PNG, and static WebP, and can convert eligible static AVIF to PNG. Original GIF, animated WebP, and animated AVIF files are outside the supported formats.
- **Audio** support includes MP3, WAV, M4A, AAC, OGG, and FLAC. The webpage or player must make the audio available to the browser.
- **If there is no right-click entry**, open the popup and use **Choose media**. If you select a listing thumbnail, open the playback page. CSS backgrounds, canvas drawings, and inaccessible cross-origin players cannot be selected directly.
- **If a download fails**, check that the browser grants access to the media source. It may be served by a different CDN domain. Each item has a 200 MiB acquisition limit. Protected media and some segmented formats are unsupported.
- **Site access** lets DouZou detect media and prepare video locally. It downloads the file when you choose to save it. You can restrict site access on the browser’s extensions page.

## Develop

Node.js 20 or newer is required.

```sh
npm ci
npm test
npm run package
```

`npm run package` creates `dist/DouZou-v0.1.13.zip`. To work from source, run `npm run build` and load the repository root. The committed fixture lets you run regular tests without FFmpeg.

## More extensions

<table>
  <tr>
    <td><a href="https://github.com/shipenghe/forge-anywhere/blob/main/README.en.md"><img src="https://raw.githubusercontent.com/shipenghe/forge-anywhere/main/docs/forge-anywhere-icon.png" width="56" height="56" alt="Forge Anywhere"></a></td>
    <td><strong><a href="https://github.com/shipenghe/forge-anywhere/blob/main/README.en.md">Forge Anywhere</a></strong><br>Send images, videos, and audio from webpages to a Forge or Tusi canvas.</td>
  </tr>
  <tr>
    <td><a href="https://github.com/shipenghe/geshao-collector/blob/main/README.en.md"><img src="https://raw.githubusercontent.com/shipenghe/geshao-collector/main/icons/icon128.png" width="56" height="56" alt="Geshao Collector"></a></td>
    <td><strong><a href="https://github.com/shipenghe/geshao-collector/blob/main/README.en.md">Geshao Collector</a></strong><br>Collect audio and lyrics from music websites for your medleys.</td>
  </tr>
</table>
