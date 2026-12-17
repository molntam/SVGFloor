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

## Measurements and guides

- Right-click an object and choose **Top**, **Right**, **Bottom** or **Left** under **Measurements**. Use the same buttons in the sidebar to combine sides or remove a measurement. The labels follow the object when you move, rotate or resize it. Lines and walls have two sides along their length.
- Right-click a dimension label or use its unit selector in the sidebar. Each measurement can follow the plan unit or use m, cm, mm, ft or in independently. This also applies to dimensions drawn with **D**. Area labels have a separate square-unit selector. Plain text from other SVG applications remains text.
- Drag from the top ruler for a horizontal guide or from the left ruler for a vertical one. Hold **Shift** to snap the guide to the grid. Click a ruler to enter a coordinate or double-click a guide to adjust it. Select a guide and press **Delete** or drag it back over the ruler to remove it.
- Right-click a ruler or open **Plan settings → Guides** to hide, lock, clear or change snapping. Locked guides still snap. Hold **Alt** to bypass snapping while drawing. Guides are saved in the project and stay out of exports and printouts.

## SVG and scale

SVG import accepts vector shapes, paths, local references, groups, text, gradients and basic CSS class styles. **Preserve SVG layers** is checked when layers are found. It preserves Inkscape layer names, nested layers, visibility, locks and drawing order. The importer also recognizes Illustrator layer markers and uses named top-level groups if the file lacks explicit layers. The Layers panel shows the total count including sublayers. Expand the arrows to see the contents. Hiding or locking a parent applies to the whole branch.

### Editable text and shapes

When **Editable text and shapes** is checked, single-line labels, basic shapes and supported paths become individual objects. The import dialog shows the number of labels detected. Their font, alignment, letter spacing, rotation and position are preserved. Reimport the original SVG if a previous project still treats the drawing as a single piece of artwork.

- Double-click a label, press **T** and click it, or select it and edit **Text** in the sidebar. Use **Find text** above the layers or press **Ctrl + F** to locate a label by its words or layer. Select a result to zoom in and edit it. Reveal or unlock the layer first if needed.
- Select a path or polygon and press **A** or click **Edit points**. Drag the square anchors or the round curve handles. Press **Esc** when finished. Use the end handles directly on straight lines.
- Select an individual part, then use the **Select** button with its original group name in the sidebar to select related artwork together. Save as a project to retain editability, hidden layers and guide positions.
- Compound paths keep their outlines and holes. Text originally converted to outlines in another program remains a path. Complex elements such as masks, gradients, text spans or unsupported path commands retain the original artwork import mode. Use **Ungroup** to separate supported elements, or import as a single reference object for tracing.

SVG files may describe a physical page in mm, cm, in or pt. Unitless dimensions and px use 96 pixels per inch. The importer uses the SVGFloor scale attribute or a scale such as 1:100 in the title or description when available. Choose the source scale or enter the actual plan width. For two-point calibration, import as one object and use **Calibrate scale** to mark two points a known distance apart. Verify an important measurement before using a drawing for layout decisions.

The importer removes active content, external resources and embedded images. Some filters, complex CSS, font effects and other application-specific SVG features may look different. Convert them to plain vector outlines before import. Keep your original file.

## Save and export

- Plans autosave to IndexedDB on this browser and device. Select the plan name and **Open project** to browse saved plans.
- Use **Export → Download project** to keep a portable `.svgfloor` file with all objects, layers and settings. Open it from **Open project → Open file** or drop it on the canvas. Clearing browser data can remove local plans.
- **Export → Export PDF** downloads a scaled, single-page PDF. The editor uses vectors and embedded fonts for supported drawings. Complex artwork such as gradients, masks or unsupported fonts uses a high-resolution image in the PDF. The export message shows the output type and page size. Select **Actual size** or **100%** when printing. Check paper size and margins.
- **Export SVG** writes visible layers with Inkscape layer names at the selected scale. **Export PNG** creates a white-background image. Opening an SVG as a new plan preserves its original page while the drawing fits. If the drawing extends beyond it, the export expands to fit the visible artwork at the current scale.
- Editing does not send imported plans to GitHub. Avoid editing the same local project in two tabs at once.

## Controls

| Key | Action |
| --- | --- |
| V, H, Space | Select, hand, temporary pan |
| M, L, W, backslash | Rectangle, ellipse, wall, line |
| P, Enter | Add path points, finish open path. Click the first point to close a polygon |
| T, D, F | Text, dimension, furniture library |
| Ctrl + F, A | Find text, edit selected path points |
| Shift, Alt | Constrain drawing or movement, temporarily bypass snapping |
| Arrow keys, Shift + arrows | Nudge by one or ten steps |
| Ctrl + D, R, Delete | Duplicate, rotate 90°, delete |
| Ctrl + G, Ctrl + Shift + G | Group, ungroup |
| Ctrl + Z, Ctrl + Shift + Z | Undo, redo |
| Ctrl + S, Ctrl + Shift + S | Save locally, download project |
| Ctrl + ;, Ctrl + Alt + ; | Toggle guide visibility, lock or unlock guides |
| Wheel, +, −, 0 | Zoom around the pointer, zoom in, zoom out, fit plan |
| G, Esc, ? | Toggle grid, cancel, show shortcuts |

Use Command in place of Ctrl on macOS. Right-click a layer or expand it to access its options.

## Development

Serve this directory over HTTP using `npm start` or `python3 -m http.server 8080`. Run the geometry and project tests with `npm test` on Node.js 22 or newer. Before committing a release, run `npm run revision` to update asset URLs for browser caches. The deployed source is the root of `gh-pages`. To publish a tested version from main, fast-forward that branch with `git push origin main:gh-pages`.

Inter is distributed under the [SIL Open Font License](assets/Inter-OFL.txt). Toolbar icons include [Lucide](assets/Lucide-LICENSE.txt). Fonts, icons and example symbols are served from this repository.
