# CDR Analytics — Desktop App (Windows)

[![Repo](https://img.shields.io/badge/GitHub-mrbusy1%2FCDR--Analytics-181717?logo=github&logoColor=white)](https://github.com/mrbusy1/CDR-Analytics)
[![Star](https://img.shields.io/badge/%E2%98%85_Star_this_repo-support_the_project-f5c451)](https://github.com/mrbusy1/CDR-Analytics)
[![Release](https://img.shields.io/badge/Download-latest_release-2ea043)](https://github.com/mrbusy1/CDR-Analytics/releases/latest)
[![Author](https://img.shields.io/badge/Author-mrbusy.me-0ea5e9)](https://mrbusy.me)

Offline telecom CDR analysis for Windows: import Excel/CSV operator files, map columns once,
then analyse calls, contacts and locations, export a formatted Excel workbook and print
page-perfect reports. **All data stays on the computer.**

- **Repository:** https://github.com/mrbusy1/CDR-Analytics
- **Author:** **Sufian Amjad (Mr. Busy)** — developer, IT specialist & digital creator · [mrbusy.me](https://mrbusy.me) · [@mrbusy1](https://github.com/mrbusy1)
- If this is useful, please ⭐ star the repo and share it.

![CDR Analytics dashboard](docs/screenshots/01-dashboard.png)

## Screenshots

| Call analysis | Contact network graph |
| :---: | :---: |
| ![Call analysis](docs/screenshots/02-call-analysis.png) | ![Contact network graph](docs/screenshots/03-contact-analysis.png) |
| **Location map** | **Print preview (real pagination)** |
| ![Location map](docs/screenshots/04-location-analysis.png) | ![Print preview](docs/screenshots/05-print-preview.png) |
| **Column mapping** | **Sidebar GitHub card** |
| ![Column mapping](docs/screenshots/06-column-mapping.png) | ![GitHub star and share card](docs/screenshots/07-github-star-share.png) |

## Install

1. Download **`CDR Analytics Setup 2.2.0.exe`** from the [`release/`](release) folder in this repo,
   or from the [Releases page](https://github.com/mrbusy1/CDR-Analytics/releases/latest).
2. Run the installer. It installs for the current user (no admin rights) and adds Desktop and
   Start Menu shortcuts, plus an uninstaller in *Apps & features*.
3. If Windows shows "Windows protected your PC", click **More info → Run anyway**. That appears
   because the app isn't code-signed.

## Using it

1. **File → Open CDR File (Ctrl+O)**: open .xlsx, .xls, .csv or .txt.
2. **Column Mapping**: the app finds the header row on its own (operator files with title rows work). You can change the sheet, set the header row, and pick which file column goes to each CDR field. **Save as profile** (Jazz, Zong, Telenor, Ufone…) and the same layout is mapped automatically next time.
3. Dashboard / Call / Contact / Location analysis, filters (date, direction, Voice/SMS, number, duration).
4. **Export to Excel (Ctrl+E)**: a formatted workbook with Records, Summary, Top Contacts, Locations and Alerts sheets. It has a frozen header, filters, numbers kept as text, and print setup (paper, orientation, repeated titles, page X of Y).
5. **Print Preview (Ctrl+P)**: a real page-by-page preview, then **Print** or **Save PDF**.

## Settings (Ctrl+,)

- **Columns & Rows**: show/hide, reorder, rename column titles, set widths, rows per page, row numbers, compact rows, duration format.
- **CDR Import**: header row (auto or a number), Excel sheet, date format (DD/MM or MM/DD), duration unit, saved profiles.
- **Column Names**: add your own header names for each field.
- **Print**: organization, title, Case/FIR no, target, prepared by; paper A4/Legal/Letter/A3, orientation, margins, font size, rows per page, column widths, repeated header, gridlines, shading, sections to include, footer, page numbers, signature block, watermark.
- **Excel Export**: sheet name, header colours, duration as seconds or h:mm:ss, freeze, filters, fit to page width, extra sheets.
- **General**: theme, and backup/restore of all settings as a .json file.

All data stays on the computer. Only the map background needs internet.

## Star & share

The sidebar footer of the app links straight to the repository:

- **Star** — opens https://github.com/mrbusy1/CDR-Analytics (press ★ there to support the project)
- **Share** — copy the link, or send it via WhatsApp, Telegram or email
- **@mrbusy1** — https://github.com/mrbusy1 · **mrbusy.me** — https://mrbusy.me

## About the author

**Sufian Amjad (Mr. Busy)** — developer, IT specialist and digital creator.
Full-stack web development, IT systems, practical AI workflows and digital workbench tools.

- Website: https://mrbusy.me
- GitHub: https://github.com/mrbusy1

## Rebuild from source

```
npm install
npm start            # run
npm run dist         # build the Windows installer into dist/
```

## Project layout

```
main.js                 Electron main process (windows, menu, print/PDF, save dialogs)
preload.js              contextBridge API exposed to the renderer
app/                    renderer: index.html, styles, js modules, vendored libs
build/                  app icons used by electron-builder
release/                built installer published with each release
docs/screenshots/       screenshots used in this README
```
