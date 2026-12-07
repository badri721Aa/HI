import type { BoardThemeId } from '@/lib/chess/settings'

export interface BoardTheme {
  id: BoardThemeId
  name: string
  light: string
  dark: string
  /** coordinate text drawn on light / dark squares */
  coordOnLight: string
  coordOnDark: string
  lastMove: string
  selected: string
  premove: string
  /** red glow behind a king in check */
  check: string
  /** legal-move dot / capture ring */
  dot: string
  premoveDot: string
  /** outline of the square under a dragged piece */
  hover: string
}

export const BOARD_THEMES: Record<BoardThemeId, BoardTheme> = {
  slate: {
    id: 'slate',
    name: 'Slate',
    light: '#c9d2dc',
    dark: '#6d7f94',
    coordOnLight: '#5f7186',
    coordOnDark: '#dde4ec',
    lastMove: 'rgba(110, 231, 183, 0.38)',
    selected: 'rgba(16, 185, 129, 0.5)',
    premove: 'rgba(129, 140, 248, 0.55)',
    check: 'rgba(239, 68, 68, 0.95)',
    dot: 'rgba(15, 23, 42, 0.26)',
    premoveDot: 'rgba(67, 56, 202, 0.38)',
    hover: 'rgba(255, 255, 255, 0.75)',
  },
  walnut: {
    id: 'walnut',
    name: 'Walnut',
    light: '#ead3ad',
    dark: '#a87b52',
    coordOnLight: '#9a6d45',
    coordOnDark: '#f3e2c4',
    lastMove: 'rgba(214, 222, 84, 0.52)',
    selected: 'rgba(150, 196, 64, 0.62)',
    premove: 'rgba(92, 112, 196, 0.55)',
    check: 'rgba(220, 38, 38, 0.95)',
    dot: 'rgba(60, 35, 15, 0.28)',
    premoveDot: 'rgba(55, 65, 160, 0.4)',
    hover: 'rgba(255, 248, 235, 0.8)',
  },
  emerald: {
    id: 'emerald',
    name: 'Emerald',
    light: '#e4ead6',
    dark: '#5e8b6d',
    coordOnLight: '#527d61',
    coordOnDark: '#eef2e4',
    lastMove: 'rgba(250, 214, 92, 0.5)',
    selected: 'rgba(250, 204, 21, 0.55)',
    premove: 'rgba(129, 140, 248, 0.55)',
    check: 'rgba(239, 68, 68, 0.95)',
    dot: 'rgba(20, 45, 30, 0.28)',
    premoveDot: 'rgba(67, 56, 202, 0.38)',
    hover: 'rgba(255, 255, 255, 0.8)',
  },
  ice: {
    id: 'ice',
    name: 'Ice',
    light: '#eaf1f6',
    dark: '#98b2c5',
    coordOnLight: '#7d99ae',
    coordOnDark: '#f4f8fb',
    lastMove: 'rgba(45, 212, 191, 0.36)',
    selected: 'rgba(20, 184, 166, 0.45)',
    premove: 'rgba(167, 139, 250, 0.5)',
    check: 'rgba(239, 68, 68, 0.9)',
    dot: 'rgba(30, 58, 80, 0.24)',
    premoveDot: 'rgba(109, 40, 217, 0.32)',
    hover: 'rgba(30, 58, 80, 0.55)',
  },
  midnight: {
    id: 'midnight',
    name: 'Midnight',
    light: '#525b6b',
    dark: '#2c323d',
    coordOnLight: '#2c323d',
    coordOnDark: '#7c8596',
    lastMove: 'rgba(52, 211, 153, 0.3)',
    selected: 'rgba(52, 211, 153, 0.45)',
    premove: 'rgba(129, 140, 248, 0.45)',
    check: 'rgba(248, 113, 113, 0.95)',
    dot: 'rgba(255, 255, 255, 0.2)',
    premoveDot: 'rgba(165, 180, 252, 0.4)',
    hover: 'rgba(255, 255, 255, 0.6)',
  },
  sand: {
    id: 'sand',
    name: 'Sand',
    light: '#f0e7d4',
    dark: '#c4a87f',
    coordOnLight: '#b0936a',
    coordOnDark: '#f7f0e2',
    lastMove: 'rgba(245, 180, 60, 0.42)',
    selected: 'rgba(234, 140, 30, 0.45)',
    premove: 'rgba(110, 130, 220, 0.5)',
    check: 'rgba(220, 38, 38, 0.92)',
    dot: 'rgba(80, 55, 25, 0.26)',
    premoveDot: 'rgba(55, 65, 160, 0.38)',
    hover: 'rgba(255, 255, 255, 0.85)',
  },
}
