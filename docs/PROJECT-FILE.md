# Project files (.ctide)

A `.ctide` file is one Chrometide project: the world, and the steps of undo and redo behind it.

- **Container:** JSON, usually squeezed with gzip. A reader checks the first two bytes: `1f 8b` means gzip, anything else is plain JSON text.
- **Top level:** `format` (always `"chrometide-project"`), `version` (now `1`; a reader refuses a higher one), `savedAt` (ISO time), `name`, `thumbnail` (small JPEG data URL, optional), `world`, `history`.
- **`world`:** the same world object share links carry (sky, sea, land, terrains, things with their materials, camera, flight path, cutout image, and so on). It is cleaned with `tidyWorld` on the way in, so a hand-edited or damaged file cannot break the app.
- **`history`:** `past` (oldest first) and `future`, each a list of whole worlds, at most 40 steps each.

Custom materials live inside each thing's `mat`, so they travel with the world. Save writes to the same file again once a file has been chosen; Save as always asks. Where the browser has no file picker the file is downloaded instead.
