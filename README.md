# 兜走 DouZou · v0.1.13

[English](README.en.md)

把网页里的图片、视频和音频保存到电脑。兜走支持桌面版 Chrome 和 Edge，无需登录。

**[下载最新版](https://github.com/shipenghe/douzou/releases/latest)**

## 安装

1. 打开上面的发布页，在 **Assets** 中下载 `DouZou-v*.zip` 安装包。GitHub 页面底部的 **Source code (zip)** 是源码包。
2. 解压，把里面的 `DouZou` 文件夹放到准备长期保留的位置。文件夹里应当能直接看到 `manifest.json`。
3. 在浏览器地址栏输入 `chrome://extensions`（Chrome）或 `edge://extensions`（Edge）。开启 **开发者模式**，点击 **加载已解压的扩展程序**，选中上一步的 `DouZou` 文件夹。
4. 点击工具栏的拼图图标，将 **兜走** 固定到工具栏，方便从面板选取素材。

## 保存素材

1. 在普通网页上右键图片、视频或音频播放器，选 **保存到本机**。网站拦截原生右键菜单时，可点击素材附近出现的兜走图标。
2. 也可以点击工具栏里的兜走，选 **选取素材**，在网页上点中要保存的内容，再回到面板点击 **下载到本机**。如果出现来源网站的权限提示，授权后重试。
3. 面板显示 **下载完成** 后，可在浏览器下载记录或设置的下载目录里找到文件。

**音频**可以先播放再选取。以 QQ 音乐网页播放器为例，右键歌曲信息或进度条，也可以通过 **选取素材** 点播放栏。试听页面可能只提供试听片段。

**视频**建议在播放页选取。兜走优先保存完整文件，遇到受支持的分段播放时，可尝试保存已准备的片段。默认开启 **自动准备视频**。如果刚装好扩展或刚开启该设置，先刷新已打开的播放页，再播放一会儿后保存。

## 更新

从 v0.1.13 起，插件通过固定的 GitHub 仓库 ID 检查更新。若旧版在发布者改名后无法检查更新，请从上方的下载链接手动更新一次。

打开设置页，点击版本旁的 **更新** 下载新版 ZIP；也可以从 [GitHub 最新发布](https://github.com/shipenghe/douzou/releases/latest) 手动下载。解压后，把新版 `DouZou` 里的文件覆盖到原安装目录，再到浏览器扩展管理页对兜走点击 **重新加载**。保留原目录路径可以保留扩展 ID 和设置。

找不到目录时，可以在设置页点 **查看扩展详情和安装目录**。设置页也可选择跟随浏览器、简体中文或 English。

## 支持范围与常见问题

- **图片**通常保存为当前画面的 PNG。回退读取原文件时支持 JPEG、PNG 和静态 WebP；符合条件的静态 AVIF 会转成 PNG。GIF、动态 WebP 和动态 AVIF 的原文件不受支持。
- **音频**支持 MP3、WAV、M4A、AAC、OGG 和 FLAC。页面或播放器需提供可读取的音频数据。
- **右键没有入口**时，可以打开兜走面板选取素材。如果选到列表封面，先进入播放页。CSS 背景、画布绘制内容和无法访问的跨域内嵌播放器无法直接选取。
- **下载失败**时，检查浏览器是否允许访问素材来源。媒体可能由另一个 CDN 域名提供。单次获取上限为 200 MiB，受保护的媒体和部分分段格式不受支持。
- **网站访问权限**用于识别素材和在本地准备视频。兜走只在你选择保存后下载文件。可在扩展管理页限制网站访问。

## 开发

需要 Node.js 20 或更新版本。

```sh
npm ci
npm test
npm run package
```

`npm run package` 生成 `dist/DouZou-v0.1.13.zip`。从源码调试时运行 `npm run build`，再加载仓库根目录。测试使用仓库内的样本，普通测试无需 FFmpeg。

## 其他插件

<table>
  <tr>
    <td><a href="https://github.com/shipenghe/forge-anywhere#readme"><img src="https://raw.githubusercontent.com/shipenghe/forge-anywhere/main/docs/forge-anywhere-icon.png" width="56" height="56" alt="Forge Anywhere"></a></td>
    <td><strong><a href="https://github.com/shipenghe/forge-anywhere#readme">Forge Anywhere</a></strong><br>把网页图片、视频和音频发送到 Forge 或 Tusi 画布。</td>
  </tr>
  <tr>
    <td><a href="https://github.com/shipenghe/geshao-collector#readme"><img src="https://raw.githubusercontent.com/shipenghe/geshao-collector/main/icons/icon128.png" width="56" height="56" alt="歌烧素材助手"></a></td>
    <td><strong><a href="https://github.com/shipenghe/geshao-collector#readme">歌烧素材助手</a></strong><br>从音乐网页收集音频与歌词，为制作串烧准备素材。</td>
  </tr>
</table>
