# Plotform user and deployment guide

[Project overview](../README.md) · [Download packages](https://github.com/Riyen-web/Plotform/releases/latest) · [Image gallery](GALLERY.md)

A browser-based concept planner for builders, architects and landowners. The local example contains a 252 × 180 ft parcel with two intersecting roads, four row houses, a five-storey apartment building, parking, a garden and ten vacant plots.

## Demonstrate

On Windows with Node.js 24 installed, double-click **Start Plotform.cmd** in the extracted demo package. Leave the console open. On other systems, run `node demo.mjs` and visit http://127.0.0.1:4177/. The demo server listens only on this computer. Use a WebGL 2 browser with hardware acceleration. An internet connection is needed for map tiles and place searches. The studio assets and fonts are included.

1. Drag to orbit, scroll to zoom and right-drag or Shift-drag to pan. Use 2D for precision work. The sun control changes shadow direction and starts an orbit tour. The expand button hides most of the interface.
2. Click a vacant plot, change its use to a row house or apartment, adjust the floors and apply. Drag a selected object to reposition it. R changes the rotation field. Apply confirms edits. Delete removes a selection. Hold Alt for free movement without snapping. Esc exits a tool.
3. Open **Analysis → Alternatives** to save a named scenario. Save another after changing the design and compare the results. All saves are browser-local and specific to this origin. Keep JSON exports outside the browser for durable backups.
4. Use **Map** to find a place, enter latitude and longitude, or locate yourself. Trace the boundary in order without repeating the first corner. On OpenStreetMap, drag points to adjust and right-click a point to remove it. **Create 3D site** and **New rectangular site** open the site setup. Choose **Start manually** for an empty site.
5. Click the road tool, set the width and click each end of the centreline. A road must fit inside the parcel. Draw each segment separately. Crossings are permitted. Other footprints may touch but cannot overlap.
6. Enter plot width and depth, then generate. Disable **Replace vacant plots** to keep previously placed sizes. Enable **Require road frontage** to limit new plots to those sharing an edge with a road. The regular generator leaves roads unchanged.
7. Use **Analysis** to review areas and road access. Enter your own rates, flat count per floor and currency. Save assumptions before leaving. The report uses the current camera angle. Open **Export → Client report** and use the browser print dialog with A4 paper, backgrounds enabled and browser headers and footers disabled. Set client details in the report tab.
8. On narrow screens the panel button at the top right opens dimensions and results. A desktop browser and mouse are recommended for detailed editing.
9. In **Site overview**, tap a land use or its chart segment to highlight the matching footprints in 2D or 3D. Residential includes vacant plots, row houses and apartment sites. Roads & parking includes intersections once. Green space covers gardens. Unused land shows unallocated space inside the boundary. The displayed total follows the selected area unit. Tap the same category, use the × button or press Escape to clear. Highlights are temporary and stay out of saved plans and exports.

## Plan and compare layouts

For a worked example, import [West-Avenue.json](../examples/West-Avenue.json) from the demo or source archive. Its INR rates are illustrative. The 200 × 150 ft site includes 15 standard plots, two gardens, ten parking spaces and two roads.

On a new site, enter the standard plot size, minimum gardens, required parking spaces and expected sale price per standard plot. Choose the currency before entering amounts. The currency selector does no conversion. Smaller lots use the same price per unit area. Enter total land cost, civil and landscaping rates per displayed area unit, other costs and contingency. Blank costs count as zero. **Compare areas only** skips pricing.

**Generate options** runs a local geometric search. It reserves the requested minimum amenities before fitting lots. Gardens use the standard dimensions clamped to 20–30 ft wide and 20–40 ft deep. Parking uses one or more shared blocks 36 ft wide with 9 ft per space. Additional garden or parking options may use a spare strip or replace one proposed lot. Road access is on by default. Turning it off allows a separate interior-plot scenario that assumes future access for sales. Orange lots need access review.

On an existing site use **Optimize** beside **Generate plots**, or choose **Optimize land use** in the first result. The search retains buildings, existing amenities and protected plots. Keep roads, allow repositioning with up to one extra road, or try an automatic network. The generator's Replace setting controls which existing vacant plots enter its first result. Protect all remaining plots in the optimizer to restrict it to infill.

Hover, focus or tap a proposal to compare its map, served area, estimated sales, costs, profit, return on cost and unused land. The original comparison excludes potential sales of vacant plots failing the frontage or connectivity checks. **Apply proposal** saves the layout and entered rates. Undo restores the previous site. No premium is assumed for a garden or parking. Check access, entrances, setbacks and local requirements separately.

The search combines parallel road templates and a bounded beam search over orientations, positions and road combinations, including up to 24 proposed street segments in automatic networks. It tests both lot orientations and at most one continuous compact row. It displays up to five distinct options. Small, irregular or constrained sites can have fewer, and the search may miss feasible or higher-value configurations. Each proposed road connection is geometric and ends at the parcel edge. External road connections require separate verification.

## Draw and adjust individual sites

1. Select **Plot**, **Row house**, **Apartment** or **Garden**. In **Four corners**, click A, B, C and D in order around the boundary. The last click closes the shape. Use Undo corner or Backspace to correct a point. The edges cannot cross or overlap another footprint. Use **By size** for a width and depth, target area and frontage, or drag from one corner to the opposite corner for a rectangle.
2. Select an object on the canvas or search **Items**. Drag one labelled corner to move it independently of the other three. This also works on previously generated rectangles. Hold Alt for unsnapped movement. Click a blue measurement to type a precise value. On a custom shape changing AB moves B along AB, which can also change BC. Select Apply changes or press Enter after numeric edits.
3. Drag the round arrow to rotate the selection. The step control also provides clockwise and counterclockwise adjustments. With **1 in** or **2 in**, the farthest corner travels the chosen straight-line distance. You can rotate about the centre of the bounding box or pin a corner. Red previews cannot be placed. Ctrl+Z undoes a committed edit.
4. Four-sided sites use the polygon for area, unused land, costs, frontage, overlap checks and exports. Width and depth in data files describe the oriented bounding box. For custom plots, refer to the exported corners for the exact outline. The rectangular house model and setback estimate use a fitted interior rectangle. Parking and buildings remain conceptual. Choosing **Replace vacant plots** can replace hand-drawn vacant plots too.

## Present to a client

Choose a two-storey row house and select either Courtyard house or Pavilion villa. Flip front turns the building inside the site without moving the boundary. The optional boundary wall previews an entrance and reports the approximate wall length excluding that opening. Confirm driveway alignment, clearances and access independently. The wall and pool have no separate cost rate. Include extras in your assumptions.

Choose the sun icon and **Client view** after applying edits. Use the bottom controls to focus on an individual property or the whole site, change the lighting, orbit the model or save a PNG without guides. The lighting presets illustrate atmosphere and do not model local solar conditions. Press Esc to return to the editor.

## Road guides

New map sites start with the selected boundary and a grass backdrop. The grass has no area in the plan. Fit site brings all the corners back into view. Use Layers for the blue background or engineering overlays. The preloaded Greenfield example contains two internal roads that are editable project objects.

Choose **Road** and set the width. A dashed teal guide previews a 50/50 split if one is available. Pick a different direction in the list, press **Place suggested road** to accept it, or click your own start and end. Press Esc to leave without adding a road. The guide alone never changes the plan. A gold label shows what the cursor is snapping to, including corners, midpoints, the site centroid when inside the parcel, road axes and the guide. Hold Alt or turn off Snap for free placement.

The solver searches directions parallel and perpendicular to up to 12 long parcel edges, plus east–west and north–south. It bisects polygon area along each direction, checks that a continuous rectangular strip fits, and skips blocked routes. It prefers ends flush with the boundary, then shorter roads. Square ends can leave gaps on slanted boundaries. The guide discloses these distances. A manual segment shows the split from its extended centreline. Areas on either side include existing uses and deduct half of that road on each side. A 50/50 result describes area only. It does not guarantee separate legal parcels, equal vacant area or a public connection. Edit the road to see both side areas, or undo to return to the previous layout.

## Units, layout and review

- Choose length and area separately from the ruler menu. Lengths include ft, m, yd, in, cm and mm. Areas include sq ft, vaar, sq m, sq yd, acres, ha, guntha, cent and are. This app uses [1 vaar = 9 sq ft and 1 guntha = 1,089 sq ft](https://www.radevelopers.in/blog/land-measurement-gujarat). For a variable local measure, choose Custom and enter its square feet per unit. Projects store dimensions in feet and rates per square foot. Display preferences stay in this browser.
- Try **Target area** with 150 vaar and 30 ft frontage. Depth becomes 45 ft. Use **Compare** to try different proportions at the same area. Results rank the number meeting access criteria, then the total count. Choose a row and apply it.
- **Analysis → Statistics** includes setback envelopes, floor space index, density, access, parking, plot-size distribution, unsold-site exposure through the value of lots without access, break-even and a price/cost sensitivity table. Set design criteria to suit the project. Use Layers for road access, unused pockets and setback outlines. Detailed unused polygons are limited to 1,200 objects. Area totals remain available separately.
- Import a single WGS84 GeoJSON polygon without holes or an ordered CSV with a latitude,longitude header. GeoJSON coordinates use longitude then latitude. Mapped projects can export GeoJSON. To restore the complete design use the project JSON.
- In 3D the footprints control enters a street view. Drag to look and use WASD or the wheel to move. The browser and Blender use different lighting and levels of detail.

## Blender rendering

Download and extract the separate Render Kit. Export **Blender scene · GLB** in the studio. On Windows drop the file onto **Render.cmd** with Blender 4.5 installed in its standard location or on PATH. Other platforms can run the following from the extracted kit.

```sh
blender -b --factory-startup --python-exit-code 1 -P tools/render.py -- "Project - Presentation.glb" 2200
```

The number sets image width. Cycles saves a PNG and an editable, packed .blend beside the export. Allow space for large files. The optional Canopy.blend supplies detailed foliage. The studio GLB excludes all surrounding scenery. The renderer adds a removable grass backdrop. Use the regular GLB for a model without the presentation camera.

## Host the website

Upload the **contents** of `dist/` in the demo package or the extracted files of the hosting archive to the root of an HTTPS domain or subdomain. Serve index.html as the default document. Keep assets/, config.js and THIRD-PARTY.txt alongside it. Serve .js as JavaScript, .glb as model/gltf-binary, .hdr as application/octet-stream and .woff2 as font/woff2. Revalidate config.js and index.html when releasing updates. Opening index.html from the filesystem is unsupported.

The website has no account, payment or cloud database service. Restrict a private demonstration or paid deployment at the host, for example with an access gateway. Use separate authenticated deployments for separate clients if required. Access controls, service monitoring, backup procedures, customer support and jurisdiction-specific validation remain deployment responsibilities.

### Map providers

Edit `dist/config.js` after extraction, or `public/config.js` before a source build. All values are public. The default location is Pune, India. The key-free demo uses [OpenStreetMap tiles](https://operations.osmfoundation.org/policies/tiles/) and [Photon](https://github.com/komoot/photon) for user-initiated search. These community services can throttle requests or become unavailable. Review their limits before public use. For customer traffic, configure a suitable hosted or self-managed XYZ tile service and Photon-compatible search endpoint. Update attribution for the selected provider. Search text and visible map regions go to the active provider.

For Google Maps, configure a browser key with the [Maps JavaScript API](https://developers.google.com/maps/documentation/javascript/load-maps-js-api) and Geocoding API enabled, billing configured, and referrer and API restrictions for your domains. Put the key in `googleMapsKey` or use VITE_GOOGLE_MAPS_API_KEY at build time. Never enter server credentials. Test satellite tiles, geocoding, quota and failover on the published origin. No Google credentials are bundled.

## Formats

- JSON stores the complete active project, site coordinates when available, object footprints and saved assumptions. Import it through the project menu. Snapshots are separate.
- CSV lists individual objects with their dimensions and corners. DXF uses local feet, positive X east and positive Y north. X and Z in the editor increase east and south. Map projects use the first corner as the origin. Numbers such as P01 are display labels and may change after deletions.
- GLB exports the visible 3D design in metres for Blender or other glTF tools. PNG captures the studio. Print to PDF produces a land schedule and assumptions.
- Areas are computed from unrounded dimensions. Road intersections count once in the dashboard and individually in object lists. Residential area includes the full sites of vacant plots, row houses and apartment blocks.

## Limits and interpretation

This is a concept design tool. The ground is flat. Plantings within designed sites, building interiors, vehicles, amenities, architectural proportions and sun direction are illustrative. The app does not reconstruct buildings or terrain from imagery. The map tool uses a local spherical projection, a single simple polygon, at most 300 corners and an extent below 50,000 ft. It does not establish ownership or surveyed boundaries.

Packing searches selected grid angles and offsets with secondary fills. It reports a feasible count found by that search. A better arrangement may exist. A preview is limited to 3,000 bounding-box grid cells. Road frontage measures the longest shared edge with a single drawn segment. The basic frontage filter accepts a positive shared length above 0.01 ft. Enable Require route to site edge to also enforce the configured frontage and a route through intersecting or edge-sharing roads to a boundary edge. Public access beyond that edge, street widths, easements, grading, utilities, environmental constraints and zoning require separate checks. Setback and FSI calculations use simplified rectangular envelopes. Unused land is all unassigned area, some of which may be needed for those purposes.

Cost and sales totals are arithmetic scenarios. The software supplies no market rates. Houses count once per site. Estimated flats equal apartment floors times the input number of units per floor. Parking estimates assume one row of 9 ft bays and at least 34 ft block width. The visual parking model uses a representative arrangement. Review actual parking, access and buildability with qualified local professionals.

## Develop from source

Run `node tests/corners.mjs` and `node tests/manual.mjs` after building to check free drawing, rotation, size entry, presentation and mobile layouts. Use `blender -b --factory-startup -P tools/pavilion.py` to build the pool villa from the original modelling script.

Use Node.js 24 and npm. Run `npm ci`, `npm run dev` and open the displayed address. Run `npm test` for geometry and calculation checks. Run `npm run build` to create dist, then `npm run test:browser` for the production smoke test with an installed Google Chrome. The smoke test uses a temporary local preview, a clean browser profile and writes exports to .cache/. Set APP_URL to test an existing server. Map providers require separate live testing.

The provided GLB assets are ready to deploy. To regenerate them with Blender 4.5 LTS, create .cache/ and run `blender -b --factory-startup -P tools/architecture.py` from the repository root. The script generates the trees, vehicle and villa and saves the asset library. To regenerate the additional architecture and vegetation libraries, run tools/get-models.ps1 in PowerShell and run tools/district.py and tools/trees.py with the same Blender command. The runtime assembles assets and procedural geometry in src/model.ts. Third-party notices list [Poly Haven](https://polyhaven.com/license) models, sky and textures.
