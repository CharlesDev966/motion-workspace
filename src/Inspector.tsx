import { useState } from 'react'
import Properties from './Properties'
import TemplatePanel from './TemplatePanel'
import { useStore } from './store'

export default function Inspector() {
  const [tab, setTab] = useState<'Properties' | 'Template'>('Properties')
  const count = useStore((s) => s.templateControls.length)
  return (
    <div className="flex min-h-0 min-w-0 flex-col">
      <div role="tablist" className="flex border-b border-l border-[#2a2a2a] bg-[#1e1e1e]">
        {(['Properties', 'Template'] as const).map((name) => (
          <button key={name} role="tab" aria-selected={tab === name} onClick={() => setTab(name)}
            className="flex-1 border-b-2 border-transparent py-1.5 font-semibold text-neutral-500 aria-selected:border-sky-500 aria-selected:text-neutral-200">
            {name}{name === 'Template' && count > 0 ? ` (${count})` : ''}
          </button>
        ))}
      </div>
      {tab === 'Properties' ? <Properties /> : <TemplatePanel />}
    </div>
  )
}
