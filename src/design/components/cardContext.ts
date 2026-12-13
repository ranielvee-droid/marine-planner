import { createContext } from 'react'

/** True inside a Card. Cards are never nested (DESIGN.md Don'ts); Card warns when it finds itself inside one. */
export const CardContext = createContext(false)

/** True inside an interactive Card: its CardHeader carries the trailing ChevronRight. */
export const CardInteractiveContext = createContext(false)
