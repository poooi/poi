// Build a CSS relative color so the browser parses any theme color (hex,
// rgb(a), hsl(a), named) and replaces its alpha channel, exactly like
// polished's `rgba(color, alpha)` did. Keeping this as CSS avoids shipping a
// JS color parser of our own.
export const rgba = (color: string, alpha: number): string => `rgb(from ${color} r g b / ${alpha})`

export const shipAvatarColor = {
  GREY_BLUE: '#90caf960',
  GREEN: '#8bc34a60',
  YELLOW: '#fdd83560',
  ORANGE: '#fb8c0060',
  RED: '#ef535060',
  BLUE: '#1e88e560',
  PURPLE: '#8e24aa80',
  WHITE: '#e0e0e060',
  BLACK: '#00000060',
}
