# Installing, offline use, updates and the build number

synth is a web app that installs on Android from Chrome. After the first visit everything, sounds included, is on the device.

## The parts

| File | Job |
| --- | --- |
| `public/manifest.webmanifest`, `public/icons/` | Name, colors and icons for the installed app. `maskable-512.png` is the one Android crops to its own shape. |
| `scripts/pwa.mjs` | Runs at the end of `npm run build`. Puts the build number into `index.html`, lists every file in `dist/` with its content hash, and writes `dist/sw.js` and `dist/version.json`. |
| `src/pwa/sw.js` | The offline worker. `pwa.mjs` fills in its two constants. |
| `src/pwa/updates.ts` | The page's side: looks for new builds and decides when one may take over. |
| `src/pwa/BuildLabel.tsx` | The build number and update state, shown in the Sound sheet under All settings, App. `UpdateDot` marks the Sound button and All settings when a newer build waits. |
| `scripts/pwa.check.mjs` | Tests, part of `npm test`. They run the real worker and page code against a small stand-in for the browser and GitHub Pages. |

## Rules for other work on the app

- **Files:** nothing to do. Anything that ends up in `dist/` is picked up by the build. Unchanged files are not downloaded again, because they are kept by content hash. Everything in `public/` lands on the phone, so leave out what the app doesn't use.
- **Sound:** `App.tsx` calls `setPlaying()` from the engine's `onStateChange`. If you add a way to make sound that `autoComposing`, `frozen`, `recording` and `activeNotes` don't cover, add it there.
- **Screens:** any new design needs `<BuildLabel />` somewhere and `<UpdateDot />` on the way to it.
- **`index.html`:** keep the `synth-build` meta tag. The build stops without it.

## The build number

It is the number of the GitHub Actions run that published the build, so it only goes up. Numbers can skip, because test runs count too. `version` in `package.json` is not used.

## When an update takes over

The app looks for a new build when it opens, when it comes back to the front, when the connection returns, and every hour while open. A new build downloads in the background and then waits. It takes over:

- when the app is next opened after being closed,
- at once, if the app was just opened and nobody has touched it,
- when someone comes back after 10 minutes or more away with nothing playing,
- when **Update now** is pressed.

It never takes over while anything plays. The page holds a Web Lock while it makes sound, and the worker checks that lock, so this also holds across several open tabs. Until the swap the old build runs on its own complete set of files.

Every download is checked against its hash, so a half-finished deploy or an old copy at the edge can't mix two builds. A download that breaks off goes on from where it stopped, two minutes later or at the next opening.

## Why not the Cache API or Workbox

All apps on `updownupdown.github.io` share one Cache Storage. The workers of `nofone` and `cipher` clear every cache in it that isn't theirs when they update, which would wipe synth's sounds. synth keeps its files in its own IndexedDB database, `synth-offline`, which they don't touch.
