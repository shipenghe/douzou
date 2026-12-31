# DouZou

This is the standalone DouZou Chrome and Edge Manifest V3 extension. Install it as an unpacked extension from the directory containing `manifest.json`.

- Save selected media to the browser's download location. Keep DouZou's name, icons, and local download flow when porting shared media compatibility fixes from Forge Anywhere.
- Keep shared media source aligned with Forge Anywhere. Run `npm run check:forge` with the sibling checkout after syncing. Keep product-specific download handling in `localDelivery.js` and `download.js`. Use source comparison and Node tests to verify media source syncs.
- Use Node.js 20 or newer. Install dependencies with `npm ci`, run `npm test`, and run `npm run package` to build and create the release ZIP. Use `npm run build` when loading the project root directly.
- Maintain source translations in `_locales/zh_CN/messages.json` and `_locales/en/messages.json`. Run `npm run build:i18n` to regenerate the synchronous catalog and Traditional Chinese alias. Preserve the browser and manual language options.
- For each round of runtime changes, increment the patch version and keep `manifest.json`, `package.json`, both root version entries in `package-lock.json`, the bilingual README, and any version assertions in sync. Popup and Settings read the installed version from the manifest. Documentation and workflow updates alone do not change the runtime version.
- Regenerate `mseRemux.bundle.js` with `npm run build:remux` when its source changes. Keep the Mediabunny license and notice in the package. Tests use the committed fixture and need FFmpeg only to regenerate it.
- When publication is authorized, verify that the target is the public DouZou repository (GitHub ID `1465077490`). Use a stable tag `vX.Y.Z` pointing to the tested commit and attach the exact `DouZou-vX.Y.Z.zip` asset. Verify anonymous access to `https://api.github.com/repositories/1465077490/releases/latest` and the ZIP. Keep update checks independent of the owner's username.
