# PhotoGrid

A lightweight browser app for bringing photos together in a grid, customizing collages, and preparing passport photo sheets for printing.

**[Open PhotoGrid](https://jovol-studio.github.io/photo-grid/)**

![PhotoGrid sharing preview](assets/social/photo-grid-preview.jpg)

## Features

- 2 × 2, 3 × 3, and 4 × 4 grids, with alternative patterns for 3 × 3 layouts.
- Square, portrait, landscape, story, and widescreen photo shapes.
- Photo positioning and zoom, plus copying an existing photo into an empty tile.
- Adjustable borders, gutters, background colors, and rounded corners.
- Australia, Hong Kong, and UK passport print presets for 4R paper.
- PNG export through the device share sheet when supported, with a download fallback.
- Local saved work using IndexedDB.
- An information dialog available from the top-left PhotoGrid icon or name.

## How to use

Use the **globe button** beside Add photos to switch between Traditional Chinese and English. The selected language is remembered in this browser when local storage is available. Switching languages keeps photos and grid settings intact.

1. Tap an empty tile or **Add photos** and choose images from your device. To repeat an image, tap an empty tile and select a photo already in the grid.
2. Choose **Photo shape** and **Grid layout**. For a 3 × 3 grid, use the pattern picker to explore alternative arrangements.
3. Double-click or double-tap a photo to adjust its crop, or focus it and press Enter. Drag to reposition it, use the zoom slider, then choose **Save changes**. The crop preview also supports arrow keys.
4. Adjust colors, borders, gutters, and corner radius.
5. Choose **Save to Photos**. On supported devices this opens a share sheet; otherwise the browser downloads a PNG. The available save destinations depend on the browser and operating system.

Use the remove control on a photo to remove it, or **Reset** to clear all photos while keeping grid settings.

### Passport printing

Select a passport preset under **Photo shape**, add a portrait, and copy it into the remaining tiles. The presets lock layout and styling to preserve the intended print dimensions.

| Preset | Photo area | Photos per sheet | PNG size | Paper orientation |
| --- | --- | --- | --- | --- |
| Australia | 35 × 45 mm | 8 | 6000 × 4000 px | 6 × 4 inches |
| UK | 35 × 45 mm | 8 | 6000 × 4000 px | 6 × 4 inches |
| Hong Kong | 40 × 50 mm | 4 | 4000 × 6000 px | 4 × 6 inches |
| Home Return Permit (回鄉證) | 33 × 48 mm | 4 | 4000 × 6000 px | 4 × 6 inches |

The 回鄉證 preset uses the printed photo dimensions in the [National Immigration Administration’s photo guide](https://www.nia.gov.cn/n741445/n741619/n894511/c896346/content.html) (checked 6 December 2026): 33 mm wide × 48 mm high, with a 30 × 40 mm effective area. [Hong Kong CTS’s application requirements](https://www.ctshk.com/mep/zh/ch-chinapermit/) also require a recent pure-white-background photo and its matching photo-validation receipt. This preset sets the outer print dimensions; it does not validate the effective area or produce the required digital submission or receipt.

These are the app’s configured layouts, not a certification of passport compliance. Follow the on-screen preset note. Set the physical print size explicitly, disable scaling and cropping, and cut away the external guides. Pixel dimensions alone do not ensure that a printer uses the correct paper size.

The app does not check head size, change photo backgrounds, or validate passport eligibility. Check the issuing authority’s current requirements before taking and printing a photo.

When editing a photo with a passport preset selected, **Show head guide and ruler** overlays a translucent head-and-shoulders guide with the preset’s print dimensions and available head-size measurements. Use it as a positioning aid only; official requirements vary, and the guide does not validate the photo.

## Run locally

This is a static HTML, CSS, and JavaScript app. No package installation, build step, or backend is required.

From the repository root, start a local server with Python 3:

```sh
python3 -m http.server 8000
```

Open <http://localhost:8000>. Use a modern browser with JavaScript, Canvas, native dialogs, and IndexedDB support. The device share feature requires browser support and a secure context such as HTTPS or localhost; PNG download is the fallback.

## Source layout

```text
index.html                   App controls, dialogs, and sharing metadata
assets/app.js                Grid rendering, crop editing, storage, and PNG export
assets/index.css             Responsive styles
assets/i18n.js                English/Traditional Chinese UI translations
assets/icons/                App icons
assets/social/               Social sharing preview
site.webmanifest             App name, icons, and standalone launch settings
tests/passport-presets.cjs   Passport layout and export regression tests
LICENSE                      GNU GPL v3 license text
```

The manifest supplies home-screen metadata. There is no service worker, so offline availability is not guaranteed.

## Validation

Run the existing regression tests with Node.js 18 or newer:

```sh
node --test tests/*.cjs
node --check assets/app.js
git diff --check
```

For UI changes, also check a desktop and narrow mobile viewport: adding photos, changing layouts, crop editing, export, reset, and opening/closing the About dialog with both pointer and keyboard input.

## Storage and privacy

The grid editor reads and processes selected photos in the browser. Its application code stores photos, crop edits, and settings in IndexedDB on the current device rather than uploading them to an application server. Browser storage is not a backup: clearing site data, private browsing, or storage restrictions can remove or prevent saved work. Export important grids.

The page loads Google Tag Manager (`GTM-N5M4MSQV`), which can run externally configured analytics tags. Those tags are not defined in this repository. Review or replace that configuration before deploying your own copy; do not assume the entire page makes no third-party requests.

## GitHub Pages and sharing previews

Publish the repository root through GitHub Pages. The HTML and assets can be served directly without a build. Keep relative asset paths so the app works under `/photo-grid/`.

The canonical URL, Open Graph tags, and Twitter card tags in `index.html` currently point to `https://jovol-studio.github.io/photo-grid/`. Update their absolute URLs if hosting a fork elsewhere. The sharing image is `assets/social/photo-grid-preview.jpg` (1200 × 630).

After deploying preview changes, inspect the public URL with [Facebook Sharing Debugger](https://developers.facebook.com/tools/debug/) and [LinkedIn Post Inspector](https://www.linkedin.com/post-inspector/). If an old image persists, publish the replacement with a new filename and update both image metadata URLs.

## License and feedback

The source code is licensed under the **GNU General Public License v3.0**. See [LICENSE](LICENSE) for the full terms.

Report bugs or suggest improvements through [GitHub Issues](https://github.com/jovol-studio/photo-grid/issues). Include your browser, device, and steps to reproduce the issue.
