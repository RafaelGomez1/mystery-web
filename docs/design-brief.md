# Design brief: `?perf`, a performance readout for the Display

Source: `docs/plan.md`. Mode: Operate (a diagnostic, read once from a photo of a TV). Established noir world; a sibling of `?keys`.

- **Job:** the owner plays a minute on their own TV, photographs the corner of the screen, and the photo alone says which browser it was and what was slow.
- **Layout:** one opaque panel, bottom left, over everything. A line with browser, commit and size; then two small tables, keys and animations, one row per thing that has happened. Numbers right-aligned, tabular, with units in the heading.
- **Reading it:** targets are written in the headings ("meta 100 ms"); a figure past its target is bold and in the alarm colour, and the target beside it says so without colour.
- **States:** nothing measured yet (one line saying what to do), a few rows, every row (11) at 1080p and at phone size, a browser without the Event Timing API, reduced motion on (said in the panel, since animations are then different).
- **Behaviour:** redrawn only when nothing is moving. No focus, no pointer, no live region, hidden from assistive technology like any instrument over the page.
- **Anti-goals:** no graphs, no buttons, no reset key, no storage, no change to any animation.
