# Hand-rolled chunk-level virtualization, not a windowing library

The client renders the Grid with custom virtualization at the **Chunk** level rather
than `react-window` / `react-virtualized`. A "camera" tracks the pan offset and zoom;
each frame we compute which Chunks intersect the viewport (~9–16) and render only
those as positioned elements, each drawing its 100 Cells as plain DOM. The Grid is
**panned by dragging** (map-style), not native-scrolled, with a **light discrete
zoom** (a CSS transform scale on the pan layer; min zoom clamped so the visible Chunk
count stays bounded).

The off-the-shelf libraries are built for *finite* grids indexed `0…count-1` with no
notion of negative indices or an unbounded plane — both of which the Grid requires
(chunk -1 is as real as chunk 1). Faking it with a large positive offset and a giant
count leaks offset math everywhere and breaks scrollbars. Hand-rolling is *less* total
effort than fighting the library, and the Chunk is already the generation and
addressing unit, so reusing it as the virtualization unit is a clean convergence.

Rejected: `react-window` + offset hack (fragile for bidirectional-infinite); a
Canvas/WebGL renderer (smoother at scale but needs hand-built hit-testing to map a
click back to a Cell — more than this project needs).
