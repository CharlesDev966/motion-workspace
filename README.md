# Motion Workspace

After Effects style editor built with React, TypeScript, Tailwind CSS, Zustand, Lucide and HTML5 Canvas.

```bash
npm install
npm run dev
```

- Click a layer to select it, drag to move it.
- Drag a corner handle to resize. Drag the top knob, or just outside a corner, to rotate (Shift snaps to 15°).
- Space plays or pauses. Click or drag the ruler to scrub.
- Drag a timeline bar to shift it, or drag its edges to trim.
- Click a stopwatch to animate a property; edits then set keyframes at the playhead.
- Drag diamonds to retime, right-click to cycle easing (applies from that key to the next), Delete removes.
- **Export MP4** renders 1920x1080 H.264 in the browser (WebCodecs), on a black background.
- Drag rows in the Layers panel to reorder.

`src/render.ts` holds the pure `renderCanvas(ctx, layers, currentTime)`; selection handles are drawn separately.
