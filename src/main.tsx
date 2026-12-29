import { createRoot } from 'react-dom/client'
import App from './App'
import { applyStartupBackdrop } from './backdrops'
import { loadFonts } from './fonts'
import './index.css'

applyStartupBackdrop()
// wait briefly for web fonts so the first canvas draw is correct; never block on a slow network
void Promise.race([loadFonts(), new Promise((done) => setTimeout(done, 2500))])
  .then(() => createRoot(document.getElementById('root')!).render(<App />))
