'use client'
// Global chess context contract. The provider implementation lives in
// components/chess/chess-provider.tsx and is mounted once in app/layout.tsx.
import { createContext, useContext } from 'react'
import type { User } from '@supabase/supabase-js'
import type { ChessGame, ChessPlayer } from '@/lib/chess/types'

export interface OnlineUser {
  user_id: string
  name: string
  status: 'online' | 'playing'
  game_id?: string
}

export interface ChessContextValue {
  /** undefined while loading, null when signed out */
  user: User | null | undefined
  /** my display name from profiles */
  myName: string | null
  /** my chess ratings/stats (null until loaded or when signed out) */
  player: ChessPlayer | null
  refreshPlayer: () => Promise<void>
  /** everyone currently on the site's chess presence channel, keyed by user id */
  online: Map<string, OnlineUser>
  /** my in-progress game, if any (kept fresh by the provider) */
  activeGame: ChessGame | null
  refreshActiveGame: () => Promise<void>
}

export const ChessContext = createContext<ChessContextValue>({
  user: undefined,
  myName: null,
  player: null,
  refreshPlayer: async () => {},
  online: new Map(),
  activeGame: null,
  refreshActiveGame: async () => {},
})

export function useChess(): ChessContextValue {
  return useContext(ChessContext)
}
