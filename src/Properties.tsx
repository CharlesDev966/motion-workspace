import { PinButton } from './TemplatePanel'
import { ExpressionDrawer, FxButton } from './Expressions'
import { useState } from 'react'
import { Timer } from 'lucide-react'
import AlignBar from './AlignBar'
import { useStore, type Blend, type TextAnim, type Mask } from './store'
import CurveEditor from './CurveEditor'
import { DEFAULT_BLOBS } from './mesh'
import { TEXT_ANIMS, type AnimBy } from './textAnim'
import { applyRamp, RAMPS } from './speed'
import MotionControls from './MotionControls'
import EffectsRack from './EffectsRack'
import GradientEditor, { Range } from './GradientEditor'
import { FONTS, nearestWeight, textBox } from './fonts'
import { getAnimatedLayerState, type Prop } from './animate'
import { counterBox, counting } from './counter'
import CounterPanel from './CounterPanel'

const input = 'w-full rounded border border-[#2a2a2a] bg-[#121212] px-2 py-0.5 focus:border-sky-500 focus:outline-none'

function Num({ label, value, onChange, min, max, step = 1, short }: {
  short?: boolean; label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number
}) {
  const [draft, setDraft] = useState<string | null>(null) // lets you type "-" or clear the field
  return (
    <label className="flex items-center gap-2">
      <span className={`shrink-0 whitespace-nowrap text-neutral-400 ${short ? 'w-3' : 'w-24'}`}>{label}</span>
      <input type="number" className={input} min={min} max={max} step={step}
        value={draft ?? Math.round(value * 100) / 100}
        onBlur={() => setDraft(null)}
        onChange={(e) => {
          setDraft(e.target.value)
          const v = e.target.valueAsNumber
          if (Number.isFinite(v)) onChange(Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v)))
        }} />
    </label>
  )
}

function Stopwatch({ id, label, props }: { id: string; label: string; props: Prop[] }) {
  const on = useStore((s) => props.some((p) => s.layers.find((l) => l.id === id)?.keyframes[p]?.length))
  return (
    <span className="flex shrink-0 items-center gap-0.5">
      <button type="button" aria-pressed={on} aria-label={`Animate ${label}`} title={`Animate ${label}`}
        onClick={() => useStore.getState().toggleStopwatch(id, props)}>
        <Timer size={14} className={on ? 'text-sky-400' : 'text-neutral-600'} />
      </button>
      {props.map((p) => <FxButton key={p} id={id} prop={p} label={props.length > 1 ? p.toUpperCase() : ''} />)}
    </span>
  )
}

/** Keyframeable slider row. */
function Slide({ id, prop, label, value, max, unit, onChange, min = 0 }: {
  min?: number; id: string; prop: Prop; label: string; value: number; max: number; unit: string; onChange: (v: number) => void
}) {
  return (
    <div className="flex items-center gap-2">
      <Stopwatch id={id} label={label} props={[prop]} />
      <label className="flex min-w-0 flex-1 items-center gap-2">
        <span className="min-w-16 shrink-0 whitespace-nowrap text-neutral-400">{label}</span>
        <input type="range" className="min-w-0 flex-1 accent-sky-500" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} />
        <span className="w-10 text-right tabular-nums">{Math.round(value)}{unit}</span>
      </label>
    </div>
  )
}

export default function Properties() {
  const base = useStore((s) => s.layers.find((l) => l.id === s.selectedId))
  const time = useStore((s) => s.currentTime)
  // fields edit the keyframed value; expressions are applied on top when drawing
  const layer = base && getAnimatedLayerState({ ...base, expressions: undefined }, time)
  const update = useStore((s) => s.update)
  const perspective = useStore((s) => s.perspective)
  const layers = useStore((s) => s.layers)
  const set = (patch: Parameters<typeof update>[1]) => layer && update(layer.id, patch)
  // type settings also resize the box, so letters are never squeezed
  const typeset = (patch: Partial<NonNullable<typeof layer>>) => {
    const next = { ...base!, ...layer!, ...patch }
    set({ ...patch, ...(counting(next) ? counterBox(next) : textBox(next)) })
  }
  return (
    <aside className="min-h-0 flex-1 overflow-y-auto border-l border-[#2a2a2a] bg-[#1e1e1e]">
      {!layer ? <p className="p-3 text-neutral-500">Select a layer to edit it.</p> : (<>
        <CurveEditor />
        <button type="button" onClick={() => useStore.setState({ beatOpen: true })} className="mx-3 mt-2 rounded border border-[#2a2a2a] px-2 py-1 hover:bg-[#2a2a2a]">Beat Sync</button>
        <fieldset key={layer.id} disabled={layer.locked} className="min-w-0 space-y-1 px-3 py-2 disabled:opacity-50">
          {layer.type === 'camera' ? (
            <>
              <p className="text-neutral-500">Moves the view of the whole scene. 3D layers with Z depth shift with parallax.</p>
              {([['panX', 'Pan X', undefined, undefined], ['panY', 'Pan Y', undefined, undefined], ['zoom', 'Zoom %', 10, 800], ['tilt', 'Roll °', -180, 180], ['parallax', 'Parallax %', 0, 200]] as const).map(([prop, label, min, max]) => (
                <div key={prop} className="flex items-center gap-2">
                  <Stopwatch id={layer.id} label={label} props={[prop]} />
                  <div className="flex-1"><Num label={label} value={layer[prop]} min={min} max={max} onChange={(v) => set({ [prop]: v })} /></div>
                </div>
              ))}
            </>
          ) : layer.type === 'adjustment' ? (
            <>
              <p className="text-neutral-500">Effects here apply to every layer below this one.</p>
              <div className="flex items-center gap-2">
                <Stopwatch id={layer.id} label="Opacity" props={['opacity']} />
                <div className="flex-1"><Num label="Strength %" value={layer.opacity * 100} min={0} max={100} onChange={(v) => set({ opacity: v / 100 })} /></div>
              </div>
            </>
          ) : (<>
          <h3 className="font-semibold">Transform</h3>
          <AlignBar />
          <div data-prop="position" className="space-y-1">
          <div className="flex items-center gap-2"><Stopwatch id={layer.id} label="Position" props={['x', 'y']} />Position</div>
          <div className="grid grid-cols-2 gap-2">
            <Num short label="X" value={layer.x} onChange={(x) => set({ x })} />
            <Num short label="Y" value={layer.y} onChange={(y) => set({ y })} />
          </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Num short label="W" value={layer.width} min={1} onChange={(width) => set({ width })} />
            <Num short label="H" value={layer.height} min={1} onChange={(height) => set({ height })} />
          </div>
          <div data-prop="scale" className="flex items-center gap-2">
            <Stopwatch id={layer.id} label="Scale" props={['scale']} />
            <div className="flex-1"><Num label="Scale %" value={layer.scale * 100} min={1} onChange={(v) => set({ scale: v / 100 })} /></div>
            <PinButton layerId={layer.id} type="numberSlider" prop="scale" />
          </div>
          <div data-prop="rotation" className="flex items-center gap-2">
            <Stopwatch id={layer.id} label="Rotation" props={['rotation']} />
            <div className="flex-1"><Num label="Rotation °" value={layer.rotation} onChange={(rotation) => set({ rotation })} /></div>
            <PinButton layerId={layer.id} type="numberSlider" prop="rotation" />
          </div>
          <label className="flex items-center gap-2" title="Turns the layer to face the way its position keyframes move it. Rotation is added on top.">
            <input type="checkbox" checked={layer.autoOrient} onChange={(e) => set({ autoOrient: e.target.checked })} /> Auto-Orient to Path
          </label>
          {layer.autoOrient && !base!.keyframes.x?.length && !base!.keyframes.y?.length && (
            <p className="text-neutral-500">Animate Position to give it a direction.</p>
          )}
          <div data-prop="opacity" className="flex items-center gap-2">
            <Stopwatch id={layer.id} label="Opacity" props={['opacity']} />
            <div className="flex-1"><Num label="Opacity %" value={layer.opacity * 100} min={0} max={100} onChange={(v) => set({ opacity: v / 100 })} /></div>
            <PinButton layerId={layer.id} type="numberSlider" prop="opacity" />
          </div>
          {layer.threeD && (
            <>
              <h3 className="pt-1 font-semibold">3D</h3>
              {([['rotateX', 'Rotate X°', -90, 90], ['rotateY', 'Rotate Y°', -90, 90], ['z', 'Z Depth', -500, 500]] as const).map(([prop, label, min, max]) => (
                <div key={prop} className="flex items-center gap-2">
                  <Stopwatch id={layer.id} label={label} props={[prop]} />
                  <div className="flex-1"><Num label={label} value={layer[prop]} min={min} max={max} onChange={(v) => set({ [prop]: v })} /></div>
                </div>
              ))}
              <label className="flex items-center gap-2" title="Camera distance, shared by the whole composition">
                <span className="w-24 shrink-0 whitespace-nowrap text-neutral-400">Perspective</span>
                <input type="range" className="min-w-0 flex-1 accent-sky-500" min={400} max={2000} step={10} value={perspective}
                  onChange={(e) => useStore.setState({ perspective: Number(e.target.value) })} />
                <span className="w-12 text-right tabular-nums">{perspective}px</span>
              </label>
            </>
          )}
          <h3 className="pt-1 font-semibold">Appearance</h3>
          {layer.type === 'image' && <div className="flex items-center gap-2 text-neutral-400">Image Replace <PinButton layerId={layer.id} type="imageSrc" /></div>}
          {layer.type !== 'image' && layer.type !== 'group' && !(((layer.type === 'path' && !(layer.closed && layer.strokeFill)) || ((layer.type === 'rect' || layer.type === 'circle') && layer.stroke && !layer.strokeFill))) && (
            <>
              <div className="flex gap-1">
                {([['solid', 'Solid Color'], ['gradient', 'Linear Gradient'], ['mesh', 'Mesh']] as const)
                  .filter(([type]) => type !== 'mesh' || layer.type === 'rect' || layer.type === 'circle').map(([fillType, label]) => (
                  <button key={fillType} type="button" aria-pressed={layer.fillType === fillType}
                    onClick={() => set({ fillType, ...(fillType === 'mesh' && !layer.blobs.length && { blobs: DEFAULT_BLOBS }) })}
                    className="flex-1 rounded border border-[#2a2a2a] py-0.5 aria-pressed:border-sky-500 aria-pressed:text-sky-400">
                    {label}
                  </button>
                ))}
              </div>
              {layer.fillType === 'solid' ? (
                <label className="flex items-center gap-2">
                  <span className="w-24 shrink-0 whitespace-nowrap text-neutral-400">Fill color</span>
                  <PinButton layerId={layer.id} type="fillColor" />
                  <input type="color" value={layer.fill} onChange={(e) => set({ fill: e.target.value })} className="h-6 w-full bg-transparent" />
                </label>
              ) : <GradientEditor layer={layer} set={set} />}
              {layer.fillType === 'mesh' && (
                <>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={layer.flow} onChange={(e) => set({ flow: e.target.checked })} /> Animated Drift
                  </label>
                  {layer.flow && <Num label="Speed ×" value={layer.driftSpeed} min={0.1} max={3} step={0.1} onChange={(driftSpeed) => set({ driftSpeed })} />}
                </>
              )}
              {(layer.type === 'rect' || layer.type === 'circle') && <Range label="Film Grain %" value={layer.grain} min={0} max={100} onChange={(grain) => set({ grain })} />}
              {layer.fillType === 'gradient' && (
                <div className="flex items-center gap-2">
                  <Stopwatch id={layer.id} label="Gradient angle" props={['gradientAngle']} />
                  <div className="flex-1"><Num label="Angle °" value={layer.gradientAngle} min={0} max={360} onChange={(gradientAngle) => set({ gradientAngle })} /></div>
                </div>
              )}
              {layer.fillType === 'gradient' && <Range label="Angle" value={layer.gradientAngle} min={0} max={360} onChange={(gradientAngle) => set({ gradientAngle })} />}
            </>
          )}
          {layer.type === 'text' && (
            <>
              <label className="flex items-center gap-2">
                <span className="w-24 shrink-0 whitespace-nowrap text-neutral-400">Text {!counting(layer) && <PinButton layerId={layer.id} type="text" />}</span>
                <textarea rows={2} className={input} value={layer.text} disabled={counting(layer)}
                  title={counting(layer) ? 'The number counter is supplying the text' : undefined} onChange={(e) => typeset({ text: e.target.value })} />
              </label>
              <CounterPanel base={base!} value={layer.counterValue} />
              <label className="flex items-center gap-2">
                <span className="w-24 shrink-0 text-neutral-400">Font</span>
                <select className={input} value={layer.fontFamily} onChange={(e) => typeset({ fontFamily: e.target.value, fontWeight: nearestWeight(e.target.value, layer.fontWeight) })}>
                  {Object.keys(FONTS).map((f) => <option key={f}>{f}</option>)}
                </select>
              </label>
              <label className="flex items-center gap-2">
                <span className="w-24 shrink-0 text-neutral-400">Weight</span>
                <select className={input} value={nearestWeight(layer.fontFamily, layer.fontWeight)} onChange={(e) => typeset({ fontWeight: Number(e.target.value) })}>
                  {(FONTS[layer.fontFamily] ?? [layer.fontWeight]).map((w) => <option key={w}>{w}</option>)}
                </select>
              </label>
              <Range label="Letter spacing" value={layer.letterSpacing} min={-20} max={40} step={0.5} onChange={(letterSpacing) => typeset({ letterSpacing })} />
              <Range label="Line Height" value={layer.lineHeight} min={0.7} max={2} step={0.01} onChange={(lineHeight) => typeset({ lineHeight })} />
              <div className="flex items-center gap-2"><div className="min-w-0 flex-1"><Num label="Font size" value={layer.fontSize} min={1} onChange={(fontSize) => typeset({ fontSize })} /></div><PinButton layerId={layer.id} type="numberSlider" prop="fontSize" /></div>
              <label className="flex items-center gap-2">
                <span className="w-24 shrink-0 whitespace-nowrap text-neutral-400">Text Path</span>
                <select className={input} value={layer.textPath === 'circle' || layers.some((o) => o.id === layer.textPath) ? layer.textPath : ''}
                  onChange={(e) => set({ textPath: e.target.value })}>
                  <option value="">None</option><option value="circle">Circle / Ring</option>
                  {layers.filter((o) => o.type === 'path').map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                </select>
              </label>
              {(layer.textPath === 'circle' || layers.some((o) => o.id === layer.textPath)) && (
                <>
                  <Slide id={layer.id} prop="pathOffset" label="Path Offset" value={layer.pathOffset} min={-100} max={200} unit="%" onChange={(pathOffset) => set({ pathOffset })} />
                  {layer.textPath === 'circle'
                    ? <Slide id={layer.id} prop="pathRadius" label="Circle Radius" value={layer.pathRadius} min={50} max={1000} unit="px" onChange={(pathRadius) => set({ pathRadius })} />
                    : <p className="text-neutral-500">The words follow the drawn path, wherever this layer sits. Hide the path layer to show only the text.</p>}
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={layer.pathFlip} onChange={(e) => set({ pathFlip: e.target.checked })} /> Flip Side
                  </label>
                </>
              )}
              <label className="flex items-center gap-2">
                <span className="w-24 shrink-0 whitespace-nowrap text-neutral-400">Text Animation</span>
                <select className={input} value={layer.textAnim} onChange={(e) => set({ textAnim: e.target.value as TextAnim })}>
                  {TEXT_ANIMS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
              </label>
              {layer.textAnim !== 'none' && (
                <>
                  <label className="flex items-center gap-2">
                    <span className="w-24 shrink-0 text-neutral-400">Animate By</span>
                    <select className={input} value={layer.animBy} onChange={(e) => set({ animBy: e.target.value as AnimBy })}>
                      <option value="character">Character</option><option value="word">Word</option><option value="line">Line</option>
                    </select>
                  </label>
                  <Range label="Anim Duration (s)" value={layer.animDuration} min={0.2} max={4} step={0.1} onChange={(animDuration) => set({ animDuration })} />
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={layer.animOut} onChange={(e) => set({ animOut: e.target.checked })} /> Animate Out
                  </label>
                  {layer.textAnim === 'typewriter' && (
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={layer.cursor} onChange={(e) => set({ cursor: e.target.checked })} /> Blinking cursor
                    </label>
                  )}
                </>
              )}
            </>
          )}
          <label className="flex items-center gap-2">
            <span className="w-24 shrink-0 whitespace-nowrap text-neutral-400">Mask</span>
            <select className={input} value={layer.mask} onChange={(e) => set({ mask: e.target.value as Mask })}>
              <option value="none">None</option><option value="circle">Circle</option>
              <option value="rounded">Rounded Rectangle</option><option value="star">Star</option>
              <option value="iris">Iris (animatable)</option>
            </select>
          </label>
          {layer.mask === 'iris' && <Slide id={layer.id} prop="maskScale" label="Iris" value={layer.maskScale} max={100} unit="%" onChange={(maskScale) => set({ maskScale })} />}
          {(layer.type === 'rect' || layer.type === 'circle' || layer.type === 'path') && (
            <>
              {layer.type === 'path' ? (
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={layer.smooth} onChange={(e) => set({ smooth: e.target.checked })} /> Smooth curve
                </label>
              ) : (
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={layer.stroke} onChange={(e) => set({ stroke: e.target.checked })} /> Stroke &amp; Trim Paths
              </label>
              )}
              {(layer.stroke || layer.type === 'path') && (
                <>
                  {(layer.type !== 'path' || layer.closed) && (
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={layer.strokeFill} onChange={(e) => set({ strokeFill: e.target.checked })} /> Keep fill
                  </label>
                  )}
                  <label className="flex items-center gap-2">
                    <span className="w-24 shrink-0 whitespace-nowrap text-neutral-400">Stroke color</span>
                    <PinButton layerId={layer.id} type="strokeColor" />
                    <input type="color" value={layer.strokeColor} onChange={(e) => set({ strokeColor: e.target.value })} className="h-6 w-full bg-transparent" />
                  </label>
                  <div className="flex items-center gap-2"><div className="min-w-0 flex-1"><Num label="Width px" value={layer.strokeWidth} min={1} max={40} onChange={(strokeWidth) => set({ strokeWidth })} /></div><PinButton layerId={layer.id} type="numberSlider" prop="strokeWidth" /></div>
                  <label className="flex items-center gap-2">
                    <span className="w-24 shrink-0 whitespace-nowrap text-neutral-400">Line cap</span>
                    <select className={input} value={layer.lineCap} onChange={(e) => set({ lineCap: e.target.value as 'butt' | 'round' })}>
                      <option value="butt">butt</option><option value="round">round</option>
                    </select>
                  </label>
                  <Slide id={layer.id} prop="trimStart" label="Start" value={layer.trimStart} max={100} unit="%" onChange={(trimStart) => set({ trimStart })} />
                  <div className="flex items-center gap-2"><div className="min-w-0 flex-1"><Slide id={layer.id} prop="trimEnd" label="End" value={layer.trimEnd} max={100} unit="%" onChange={(trimEnd) => set({ trimEnd })} /></div><PinButton layerId={layer.id} type="numberSlider" prop="trimEnd" /></div>
                  <Slide id={layer.id} prop="trimOffset" label="Offset" value={layer.trimOffset} max={360} unit="°" onChange={(trimOffset) => set({ trimOffset })} />
                </>
              )}
            </>
          )}
          </>)}
          {layer.type === 'group' && (
            <>
              <h3 className="pt-1 font-semibold">Time Remap</h3>
              <Slide id={layer.id} prop="speed" label="Playback Speed" value={layer.speed} min={25} max={400} unit="%" onChange={(speed) => set({ speed })} />
              <div className="flex flex-wrap gap-1">
                {RAMPS.map(([ramp, label]) => (
                  <button key={ramp} type="button" className="rounded border border-[#2a2a2a] px-1.5 py-0.5 hover:bg-[#2a2a2a]" onClick={() => applyRamp(layer.id, ramp)}>{label}</button>
                ))}
              </div>
            </>
          )}
          <MotionControls layer={layer} set={set} row={(prop, label, min, max, unit) => (
            <Slide key={prop} id={layer.id} prop={prop} label={label} value={layer[prop]} min={min} max={max} unit={unit} onChange={(v) => set({ [prop]: v })} />
          )} />
          {layer.type !== 'camera' && (<>
          <h3 className="pt-1 font-semibold">Effects</h3>
<EffectsRack layer={base!} />
          {/* values written by transitions or saved by older projects stay editable */}
          {(['brightness', 'contrast', 'saturation', 'hue', 'blur'] as const).some((p) => base!.keyframes[p]?.length || base![p] !== (p === 'hue' || p === 'blur' ? 0 : 100)) && (
            <details>
              <summary className="cursor-pointer text-neutral-400">Transition adjustments</summary>
              <div className="space-y-1 pt-1">
          {([['brightness', 'Brightness', 300, '%'], ['contrast', 'Contrast', 200, '%'], ['saturation', 'Saturation', 200, '%'], ['hue', 'Hue Rotate', 360, '°']] as const).map(([prop, label, max, unit]) => (
            <Slide key={prop} id={layer.id} prop={prop} label={label} value={layer[prop]} max={max} unit={unit} onChange={(v) => set({ [prop]: v })} />
          ))}
          <div className="flex items-center gap-2">
            <Stopwatch id={layer.id} label="Blur" props={['blur']} />
            <label className="flex min-w-0 flex-1 items-center gap-2">
              <span className="w-14 text-neutral-400">Blur</span>
              <input type="range" className="min-w-0 flex-1 accent-sky-500" min={0} max={30} value={layer.blur} onChange={(e) => set({ blur: Number(e.target.value) })} />
              <span className="w-8 text-right tabular-nums">{Math.round(layer.blur)}px</span>
            </label>
          </div>
                        </div>
            </details>
          )}
          <label className="flex items-center gap-2">
            <span className="w-24 shrink-0 whitespace-nowrap text-neutral-400">Blend mode</span>
            <select className={input} value={layer.blend} onChange={(e) => set({ blend: e.target.value as Blend })}>
              {['normal', 'multiply', 'screen', 'overlay', 'lighter'].map((b) => <option key={b}>{b}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={layer.shadow} onChange={(e) => set({ shadow: e.target.checked })} /> Drop shadow / glow
          </label>
          {layer.shadow && (
            <>
              <label className="flex items-center gap-2">
                <span className="w-24 shrink-0 whitespace-nowrap text-neutral-400">Color</span>
                <input type="color" value={layer.shadowColor} onChange={(e) => set({ shadowColor: e.target.value })} className="h-6 w-full bg-transparent" />
              </label>
              <div className="flex items-center gap-2">
                <Stopwatch id={layer.id} label="Shadow blur" props={['shadowBlur']} />
                <div className="flex-1"><Num label="Radius" value={layer.shadowBlur} min={0} max={100} onChange={(shadowBlur) => set({ shadowBlur })} /></div>
              </div>
              <Num label="X offset" value={layer.shadowX} onChange={(shadowX) => set({ shadowX })} />
              <Num label="Y offset" value={layer.shadowY} onChange={(shadowY) => set({ shadowY })} />
            </>
          )}
          <h3 className="pt-1 font-semibold">Wiggle / Camera Shake</h3>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={layer.wiggle} onChange={(e) => set({ wiggle: e.target.checked })} /> Wiggle
          </label>
          {layer.wiggle && ([['wiggleFreq', 'Frequency', 0.5, 10, 0.5, 'Hz'], ['wiggleAmp', 'Amplitude', 0, 100, 1, 'px']] as const).map(([name, label, min, max, step, unit]) => (
            <label key={name} className="flex items-center gap-2">
              <span className="w-24 shrink-0 whitespace-nowrap text-neutral-400">{label}</span>
              <input type="range" className="min-w-0 flex-1 accent-sky-500" min={min} max={max} step={step} value={layer[name]} onChange={(e) => set({ [name]: Number(e.target.value) })} />
              <span className="w-12 text-right tabular-nums">{layer[name]} {unit}</span>
            </label>
          ))}
          </>)}
        </fieldset>
      </>)}
      <ExpressionDrawer />
    </aside>
  )
}
