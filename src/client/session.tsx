import { createContext, useContext } from 'react'
import type { SessionInfo, SessionUser } from '../shared/types'

export type SessionState = {
  info: SessionInfo | null
  loading: boolean
  refresh: () => Promise<SessionInfo | null>
  setUser: (user: SessionUser | null) => void
}

export const SessionContext = createContext<SessionState>({
  info: null,
  loading: true,
  refresh: async () => null,
  setUser: () => {},
})

export function useSession(): SessionState {
  return useContext(SessionContext)
}
