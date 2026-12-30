import { useState } from 'react'
import { useStore } from './store'
import { alignToPlayhead, bulkDelete, bulkDuplicate, sequence, stagger, type StaggerMode } from './selection'

const box = 'rounded border border-[#2a2a2a] bg-[#161616] px-1 py-0.5'
const button = 'whitespace-nowrap rounded border border-[#2a2a2a] px-2 py-0.5 hover:bg-[#2a2a2a]'

export default function BulkBar() {
  const count = useStore((s) => s.selectedLayerIds.length)
  const [step, setStep] = useState('0.08')
  const [mode, setMode] = useState<StaggerMode>('down')
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs">
      <span className="rounded bg-sky-500/15 px-2 py-0.5 text-sky-300">{count} layers selected</span>
      <button className={button} onClick={() => useStore.getState().select(null)}>Clear</button>
      <input aria-label="Stagger step in seconds" type="number" min="0" step="0.01" list="stagger-steps" value={step} onChange={(e) => setStep(e.target.value)} className={`${box} w-16`} />
      <datalist id="stagger-steps"><option value="0.05" /><option value="0.10" /><option value="0.15" /></datalist>
      <select aria-label="Stagger mode" value={mode} onChange={(e) => setMode(e.target.value as StaggerMode)} className={box}>
        <option value="down">Top → Bottom</option><option value="up">Bottom → Top</option><option value="center">Center → Out</option><option value="random">Random Jitter</option>
      </select>
      <button className={button} onClick={() => stagger(Math.max(0, Number(step) || 0), mode)}>Apply Stagger</button>
      <button className={button} onClick={sequence}>Sequence End-to-End</button>
      <button className={button} onClick={() => alignToPlayhead('in')}>Align In</button>
      <button className={button} onClick={() => alignToPlayhead('out')}>Align Out</button>
      <button className={button} title="Ctrl+D" onClick={bulkDuplicate}>Duplicate</button>
      <button className={`${button} hover:text-red-400`} title="Delete" onClick={bulkDelete}>Delete</button>
    </div>
  )
}
