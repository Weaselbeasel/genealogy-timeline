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
- A large example file (about 700 people) is kept separately from this repository. Load it from the Data dialog if you want to try the features on a big tree.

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

The app you open is one file, `index.html`, but it is built from pieces so changes stay small and checked.

- `src/template.html` is the source. Edit this, never `index.html`.
- `python3 tools/build.py` (or `npm run build`) rebuilds `index.html` and the offline cache name in `sw.js`. The cache name is a hash of the app, so installed copies refresh by themselves.
- `npm test` rebuilds and runs the checks in a real browser: both views, groups, old saved files, import safety, typing, tree and timeline layout. `npm run test:stress` runs the long random-layout version.
- `tests/fixtures/` holds saved files from earlier versions. Each one must keep loading.

First time: `npm ci` then `npx playwright install chromium`.
