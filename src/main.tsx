import { createRoot } from 'react-dom/client'
import App from './App'
import { applyStartupBackdrop } from './backdrops'
import { loadFonts } from './fonts'
import './index.css'

applyStartupBackdrop()
// wait briefly for web fonts so the first canvas draw is correct; never block on a slow network
const css = document.getElementById('fonts') as HTMLLinkElement
const styled = new Promise((done) => (css.dataset.ready ? done(null) : css.addEventListener('load', done)))
void Promise.race([styled.then(loadFonts), new Promise((done) => setTimeout(done, 2500))])
  .then(() => createRoot(document.getElementById('root')!).render(<App />))
