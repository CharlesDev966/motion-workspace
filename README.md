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
- **Add Image** and **Add Audio** load local files. Audio is included in the MP4 export as AAC where the browser supports it.
- Text layers have animation presets: Typewriter, Fade Up, Pop Scale.
- Effects: blur, drop shadow/glow and blend modes.
- Duplicate a layer with the copy icon or Ctrl/Cmd+D.
- **Preview: Half** renders the editor at 960x540 to save memory; export stays 1920x1080.
- Undo: Ctrl/Cmd+Z. Redo: Ctrl+Y or Cmd+Shift+Z. 25 steps.
- Mask a layer as a circle, rounded rectangle or star.
- Save/Load Project uses `.json`. Images and audio are not embedded; re-pick them with **Relink File**.
- Click the composition label for size and duration presets.
- Pick a **Parent** on a layer row; the child follows its position, scale and rotation.
- Select a keyframe to shape the curve to the next one in Properties (drag the two handles or pick a preset).
- **Motion Blur** needs the toolbar switch and the layer's wind icon. It is skipped in Half preview and kept in export.
- Dragging a layer snaps to the composition centre lines and edges.
- Press the **?** button for all keyboard shortcuts.
- **Track Matte** cuts a layer with the alpha of the layer directly above it, which is then hidden.
- Shapes and text can use a linear gradient with a keyframeable angle.
- **Templates** loads a lower third, social promo card or text reveal.
- **Transitions** (Timeline bar) writes match cuts, dissolves, 3D flips and iris wipes as editable keyframes.
- **Add Path** draws a polyline or smooth curve that animates with Trim Paths.
- **Add Camera** adds a keyframeable Pan, Zoom and Tilt camera with 3D parallax.
- **Backdrops** applies one of 10 mesh auras (or 12 linear gradients) to a locked, oversized bottom layer, with Animated Drift and Film Grain.
- The project auto-saves in this browser; reopen the app to restore it. Images and audio need **Relink File**.
- **Wiggle** shakes a layer without keyframes.
- **Adjustment layers** apply blur, glow, blend mode and wiggle to everything below them.
- Rectangles and circles have **Stroke & Trim Paths** for loading rings and animated borders.
- Brightness, contrast, saturation and hue are under Effects, including on adjustment layers.
- **Draft** hides blur and drop shadows in the preview to save memory and time. Export and PNG always include them.
- The cube icon makes a layer **3D**: Rotate X/Y, Z Depth and a shared Perspective. Stack order, not depth, decides what is in front.
- The camera button saves the current frame as PNG.
- **Motion Sketch** (above the canvas): press Record, then drag to record position keyframes live. Esc cancels.
- **ƒx** next to a property adds a loop, bounce, float, swing, spin or custom formula expression.
- **Template** tab: pin properties into one form; pins are saved with the project.
- Drag rows in the Layers panel to reorder.

`src/render.ts` holds the pure `renderCanvas(ctx, layers, currentTime)`; selection handles are drawn separately.
