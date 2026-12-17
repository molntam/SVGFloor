# SVGFloor

[Open the floor plan editor](https://molntam.github.io/SVGFloor/)

SVGFloor is a browser-based drawing tool for scaled floor plans. It runs on GitHub Pages with no sign-in, build process or runtime dependencies. The initial office layout is an editable example.

## Make your first plan

1. Open the plan name in the top bar and choose **New plan**, or select **Import SVG**.
2. Choose the drawing scale and units. For example, at 1:200 a 2 m object measures 10 mm on paper. Changing scale keeps the real dimensions of existing objects.
3. Press **M** or choose the rectangle. Click the top-left corner once, enter a width and height, and select **Create**. Enable **Show dimensions on plan** to keep both measurements visible as you resize. You can also drag. Number fields accept values such as `2 meters`, `1,6 m`, `80 cm`, `1800 mm` and `3 ft`.
4. Press **D** and pick two points to add a dimension. Drag its round handle to offset the label and line. Use the properties panel to display the area of a rectangle, ellipse or closed polygon.
5. Press **V** to select objects. Shift-click to add to your selection. To select a region, start dragging in empty space. Drag the handles to resize or rotate, or enter values in the inspector. Press **0** to fit the plan.

The drawing scale remains available at the bottom right. The zoom control at the bottom left only affects the screen. On smaller screens, the panel button in the header opens the inspector.

## SVG and scale

SVG import accepts vector shapes, paths, local references, groups, text, gradients and basic CSS class styles. An imported file starts as a single vector object. Choose **Ungroup** to separate the next level of groups. Nested groups can be separated repeatedly. Simple rectangles, circles, ellipses, lines, polygons and text become native objects when separated. Complex parts stay as scalable vectors. You can move, resize, rotate, duplicate, delete and layer the resulting vector parts. To draw over a reference plan, lock its layer and add another one.

SVG files may describe a physical page in mm, cm, in or pt. Unitless dimensions and px use 96 pixels per inch. Choose the source scale, enter the actual plan width, or select the imported object and use **Calibrate scale** to mark two points a known distance apart. Verify an important measurement before using a drawing for layout decisions.

The importer removes active content, external resources and embedded images. Some filters, complex CSS, font effects and other application-specific SVG features may look different. Convert them to plain vector outlines before import. Keep your original file.

## Save and export

- Plans autosave to IndexedDB on this browser and device. Select the plan name and **Open project** to browse saved plans.
- Use **Export → Download project** to keep a portable `.svgfloor` file with all objects, layers and settings. Open it from **Open project → Open file** or drop it on the canvas. Clearing browser data can remove local plans.
- **Export SVG** writes visible vector layers at the selected scale with physical millimeter dimensions. **Export PNG** creates a white-background image. Choose actual size or 100% in the print dialog for scaled output. Check printer margins and paper size.
- Editing does not send imported plans to GitHub. Avoid editing the same local project in two tabs at once.

## Controls

| Key | Action |
| --- | --- |
| V, H, Space | Select, hand, temporary pan |
| M, L, W, backslash | Rectangle, ellipse, wall, line |
| P, Enter | Add path points, finish open path. Click the first point to close a polygon |
| T, D, F | Text, dimension, furniture library |
| Shift, Alt | Constrain drawing or movement, temporarily bypass snapping |
| Arrow keys, Shift + arrows | Nudge by one or ten steps |
| Ctrl + D, R, Delete | Duplicate, rotate 90°, delete |
| Ctrl + G, Ctrl + Shift + G | Group, ungroup |
| Ctrl + Z, Ctrl + Shift + Z | Undo, redo |
| Ctrl + S, Ctrl + Shift + S | Save locally, download project |
| Wheel, +, −, 0 | Zoom around the pointer, zoom in, zoom out, fit plan |
| G, Esc, ? | Toggle grid, cancel, show shortcuts |

Use Command in place of Ctrl on macOS. Right-click a layer or expand it to access its options.

## Development

Serve this directory over HTTP using `npm start` or `python3 -m http.server 8080`. Run the geometry and project tests with `npm test` on Node.js 22 or newer. Before committing a release, run `npm run revision` to update asset URLs for browser caches. The deployed source is the root of `gh-pages`. To publish a tested version from main, fast-forward that branch with `git push origin main:gh-pages`.

Inter is distributed under the [SIL Open Font License](assets/Inter-OFL.txt). Toolbar icons include [Lucide](assets/Lucide-LICENSE.txt). Fonts, icons and example symbols are served from this repository.
