import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import ConnectPage from './components/ConnectPage'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ConnectPage />
  </StrictMode>,
)
