import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

// Placeholder entry; the app shell replaces this during Phase 1 implementation.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <main style={{ padding: 24, fontFamily: 'system-ui' }}>Seafarer Assistant</main>
  </StrictMode>,
)
