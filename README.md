# Genealogy Timeline Maker

Build a family tree and a timeline in the same place. Add people, connect them
(parent, spouse, legal parent or any other link), sort them into circles and tags, give them dates, and switch to a
Gantt-style timeline that goes back to about 4000 BCE. Standalone events can sit on the timeline too.

It starts empty. Nothing is uploaded anywhere: your work is saved in your own browser.

## Use it

Open `index.html` from any static host (GitHub Pages works). On an iPad or iPhone, open the address in Safari,
choose Share, then Add to Home Screen. Once it has loaded one time it works offline.

## Your data

- **Data** (top right) opens the import and export dialog. **Download JSON file** saves a backup; **Choose a file**
  or **Load from text** brings one back.
- Browser data can be cleared by the browser, so download a backup now and then.
- A large example file (about 700 people) is in `tests/fixtures/bible-current.json`. Load it from the Data dialog if you want to try the features on a big tree.

## Tips for big trees

- **Lines** belong to connections. A new tree starts with only the default parent-to-child line. Make your own named lines (for example "Legal line" or "Blood line") with + New line in the left panel, give them a colour, style and thickness, then choose a line on any connection in a person's details. A line can be deleted once no connection uses it.
- **Groups** are labels, not people. Name them however suits you: a family, a tribe, a house. A group starts from one or more people and includes everyone descended from them by blood (spouses are not counted). Groups can sit inside groups (Ephraimites inside Israelites). In the left panel, fold a group into a single name, show only that group, or highlight it. Add people known only from a census with the group editor: paste names, choose contemporaries who are already on the tree, and they are placed in the same generation.
- **Timeline**: bars share rows wherever their names do not touch, with each name written on its bar (or just after it when the bar is too short). Select a person and press **Focus timeline on this person** to centre the timeline on them: people and events from their lifetime sit in the rows above and below, the rest fill in around them, and anything with no shared years and no close relation fades. **Show everyone** goes back. Connections show as arrows from parent to child and a red line between spouses: for the selected person (and the focused person's close relatives) by default, or for everyone with **All connections**.
- **Safety**: loading a file, pasting text or resetting asks you to confirm first, keeps a copy of what you had (the last four are listed under Data, Earlier versions), and offers Undo afterwards. Text fields (names, lanes, years) apply when you press Enter or leave the field; Escape puts the old value back.
- **Date checks**: if a child is dated before a parent, a warning appears on the person, in the details panel, in the left panel and on the timeline.
- **Pack** (on by default) slides branches together so a thin early branch shares the empty rows beside a tall later one. Turn it off for one row per person in strict top-to-bottom order.
- **Connection types**: Child of / Parent of, Descendant of / Ancestor of (for a descendant several generations down, shown with long dashes), Spouse of, Legal child of / Legal parent of, and Linked to. Change any existing connection's type from the menu beside it in the details panel.
- **Rows** (above the tree) sets the spacing: Comfortable, Compact or Dense.
- **Show levels** opens the tree down to a chosen number of levels.
- **Focus** collapses everything except the selected person's line and branch.
- **Columns**: Generation lines each generation up in its own column. Tree depth keeps each branch tight.

## Files

Plain static files, no build step: `index.html` (the whole app), `sw.js` (offline), `manifest.webmanifest` and the icons.

## Working on the code

The app you open is one file, `index.html`, but it is built from pieces so changes stay small and checked. Edit the
pieces, never `index.html`.

- `src/template.html` is the page's markup. `src/css/app.css` is the stylesheet.
- `src/js/` holds the script, one file per area. `tools/build.py` joins them, in the order of `SCRIPT_FILES`, into one
  scope, so a name declared at the top of one file can be used in the others. A new file must be added to that list.

  | File | What it does |
  | --- | --- |
  | `constants.js` | Named values: storage keys, connection types, colours, delays, limits |
  | `core.js` | Small helpers, including `html` (builds markup with every value escaped) |
  | `dates.js` | Years as decimal numbers, and how they are written |
  | `schema.js` | The saved-file format: what each field means, and `MIGRATIONS` for older files |
  | `state.js` | The working data, saving it, and the view settings (`UI`) |
  | `index.js` | Lookups rebuilt after each change: who hangs under whom, groups, date checks |
  | `tree-layout.js`, `tree-draw.js`, `tree-pointer.js` | The lineage tree |
  | `timeline-layout.js`, `timeline-draw.js` | The timeline |
  | `lines.js`, `rail.js`, `groups-dialog.js`, `inspector.js` | The left panel, the group editor and the details panel |
  | `editing.js`, `views.js` | Changes to the data; `commitChange()` redraws and saves after one |
  | `data.js` | The Data dialog: export, import, safety copies |
  | `actions.js`, `events.js` | What each button does (`ACTIONS`), and which events call what |
  | `boot.js` | Start-up, and `window.__gtm`, a hook used only by the tests |

- `python3 tools/build.py` (or `npm run build`) rebuilds `index.html` and the offline cache name in `sw.js`. The cache
  name is a hash of the app, so installed copies refresh by themselves.
- `npm run lint` checks for misspelt names, unnamed numbers and names too short to read. `npm run format` tidies the
  layout. CI runs both.
- `npm test` rebuilds and runs the checks in a real browser: both views, groups, old saved files, import safety,
  typing, tree and timeline layout. `npm run test:stress` runs the long random-layout version.
- `tests/fixtures/` holds saved files from earlier versions. Each one must keep loading.

Changing the saved-file format: bump `SCHEMA_VERSION` in `src/js/constants.js`, add a step to `MIGRATIONS` in
`src/js/schema.js`, and add a file in the old format to `tests/fixtures/`.

### Version numbers

There are three, and they move separately:

- `package.json` `version`: the app's release number. It goes up with each release.
- `v` inside saved files (`SCHEMA_VERSION`): the file format. It changes only when the format does.
- `-v1` at the end of the browser storage keys (`STORAGE_KEYS`): where data is kept in the browser. Changing it would
  lose everyone's saved data, so it stays.

First time: `npm ci` then `npx playwright install chromium`.
