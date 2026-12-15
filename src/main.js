import './style.css'
import { startBackground } from './background.js'

const stop = startBackground()

if (import.meta.hot) {
  import.meta.hot.dispose(stop)
}
