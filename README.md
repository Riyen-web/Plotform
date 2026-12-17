<p align="center"><img src="public/logo.svg" width="52" alt=""></p>
<h1 align="center">Plotform</h1>
<p align="center"><strong>Find the most valuable use of a parcel before the first road goes in.</strong></p>
<p align="center"><a href="https://github.com/Riyen-web/Plotform/releases/latest">Download the demo</a> · <a href="#the-18-lakh-decision">See the numbers</a> · <a href="docs/GALLERY.md">View the gallery</a> · <a href="docs/GUIDE.md">Read the guide</a></p>

![Greenfield Estate concept with homes, apartments, two roads, parking and a garden, rendered in Blender](docs/images/Greenfield-Estate.png)

*Greenfield Estate · Blender Cycles render of an exported Plotform site.*

## The 18 lakh decision

**Would you build 16 plots if 15 could earn ₹18 lakh more?**

A builder has 30,000 sq ft, a target plot size of 30 × 40 ft and two commitments to buyers. The development needs two gardens and ten parking spaces. Every plot needs access to a road. One change to the road alignment can change the frontage, the area available for sale and the cost of developing the site.

Plotform puts the drawing and the estimate side by side. In the **West Avenue** example, the search tested 154 layouts. Four proposals made the trade-offs visible.

| Proposal | Plots | Saleable area | Unused land | Estimated profit |
|---|---:|---:|---:|---:|
| Most plots | 16 | 16,800 sq ft | 1,560 sq ft | ₹1,27,28,182 |
| Third garden | 14 | 16,800 sq ft | 360 sq ft | ₹1,26,38,302 |
| Three extra parking spaces | 14 | 16,800 sq ft | 360 sq ft | ₹1,24,90,642 |
| **Highest profit found** | **15** | **18,000 sq ft** | **360 sq ft** | **₹1,45,28,182** |

The 16-plot plan fits 11 full-size plots and five compact ones. The 15-plot plan keeps every plot full size. Both cost the same to develop under the example assumptions. The second plan puts **1,200 more sq ft** into accessible plots. At ₹1,500 per sq ft, that difference is **₹18,00,000**. All 15 plots pass the frontage and route checks.

![West Avenue comparison with estimated revenue, costs, road access, land allocation and profit](docs/images/Compare-profit.png)

> This is a reproducible design exercise with illustrative INR rates. The figures are projections, and actual returns depend on market prices, approvals and site conditions.

<details>
<summary><strong>Reproduce the comparison and check the arithmetic</strong></summary>

Create a **200 × 150 ft** rectangular site. Keep road access required and automatic roads enabled. Set road width to 20 ft. Allow one compact row at 24 × 30 ft, require two gardens and enter ten parking spaces.

| Input | Value |
|---|---:|
| Standard 30 × 40 ft plot | ₹18,00,000 |
| Land purchase | ₹95,00,000 |
| Roads and parking | ₹185 per sq ft |
| Landscaping | ₹70 per sq ft |
| Other costs | ₹9,00,000 |
| Contingency on development costs | 7% |

Select **Generate options** and hover over **Highest profit**. The plan assigns 18,000 sq ft to plots, 6,000 to roads, 3,240 to parking and 2,400 to gardens. The remaining 360 sq ft is 1.2% of the parcel.

Revenue of ₹2,70,00,000 less estimated costs of ₹1,24,71,818 gives ₹1,45,28,182. Compact plots use the same area rate. The calculation assumes no sale premium for extra amenities.

[View the setup](docs/images/Site-setup.png) · [Import the finished plan](examples/West-Avenue.json) · [Run the example check](tests/west-avenue.test.ts)

</details>

## What the builder sees

![West Avenue in the interactive 3D studio with 15 road-facing plots, two gardens and shared parking](docs/images/Optimized-site.png)

| A decision on site | How Plotform helps |
|---|---|
| Can a buyer reach each plot? | Check shared frontage and trace an internal road route to the parcel edge. Highlight lots that fail either check. |
| Could moving a road release a usable strip? | Compare the current roads with a revised alignment, one additional road or an automatic network. Inspect the unused land directly on the plan. |
| Can a smaller row fit without resizing the whole scheme? | Preserve the standard dimensions and test one continuous compact row. Lock plots that must stay in place. |
| What does another garden or parking block cost? | Hover, focus or tap an option to see changes in plot count, projected sales, civil costs and return on cost before applying it. |
| How do we explain the design to a buyer? | Walk through the site, orbit a property, export a clean image or prepare a client report with assumptions and a site schedule. |

<table>
<tr><td width="50%"><img src="docs/images/Road-guide.png" alt="Equal-area road guide on an irregular parcel"></td><td width="50%"><img src="docs/images/Edit-home.png" alt="Independent corner handles and precise rotation on a custom home site"></td></tr>
<tr><td><strong>Road placement</strong><br>Preview a balanced split and snap to corners, midpoints or road axes.</td><td><strong>Individual plot control</strong><br>Move one corner at a time, pin a pivot or nudge rotation by inches.</td></tr>
<tr><td><img src="docs/images/Residential.png" alt="All residential land highlighted in blue"></td><td><img src="docs/images/Pavilion.png" alt="Blender rendering of the two-storey Pavilion villa"></td></tr>
<tr><td><strong>Land-use review</strong><br>Tap a category to see the exact footprints behind its total.</td><td><strong>Client presentation</strong><br>Export the design to Blender for a high-resolution architectural render.</td></tr>
</table>

## Run Plotform

Use Node.js 24 and a WebGL 2 browser. The [demo package](https://github.com/Riyen-web/Plotform/releases/latest) includes a Windows launcher. To run from source, use the following commands.

```sh
git clone https://github.com/Riyen-web/Plotform.git
cd Plotform
npm ci
npm run dev
```

Open the local URL printed by Vite. The built-in estate works without a map key. For the case study, open the project menu, choose **Import project** and select [examples/West-Avenue.json](examples/West-Avenue.json). Try [Pavilion.json](examples/Pavilion.json) for a single custom home.

## How it works

- **Site input** — Trace a parcel on the map, import a WGS84 GeoJSON polygon or coordinate CSV, or enter a rectangular site. The map supports Google Maps with a configured browser key and a key-free OpenStreetMap fallback.
- **Layout search** — A browser worker tests road patterns, plot orientations and amenity placements with a bounded beam search. It checks finalists for containment, overlap and road access. [Read the optimizer](src/optimize.ts).
- **Measurements** — Choose feet, metres, square feet, vaar, acres or custom units. Plotform calculates from the actual corners of irregular plots. Intersecting road surfaces count once in the land budget.
- **Handoff** — Save editable JSON, export a CSV schedule, DXF drawing, GLB model or PNG, and print a client report to PDF. Projects and alternatives are stored in the current browser. Export JSON for backups.

For production builds run `npm run build` and serve `dist/` from an HTTPS origin. Run `npm test` for geometry and finance checks and `npm run test:browser` after building for Chrome interaction tests. See the [deployment guide](docs/GUIDE.md#host-the-website) for map providers, hosting and backups.

## Scope

Plotform supports early feasibility and client discussions. Search results depend on the supplied constraints and can miss better arrangements. The model uses flat terrain. Confirm surveyed boundaries, external access, grading, utilities, local approval rules and costs before committing to a design.

The project is published for inspection and demonstration. No open-source license has been granted for the original project. Third-party assets and dependencies retain their [own terms and credits](public/THIRD-PARTY.txt).
