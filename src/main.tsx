import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { Zee } from './Zee'
import './update'

// Niet zoomen: iOS negeert user-scalable=no, dus knijpen en ctrl+scrollen (trackpad) hier tegenhouden
const stop = (e: Event) => e.preventDefault()
document.addEventListener('gesturestart', stop)
document.addEventListener('gesturechange', stop)
document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault() }, { passive: false })
document.addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault() }, { passive: false })

createRoot(document.getElementById('root')!).render(<StrictMode><Zee /><App /></StrictMode>)
