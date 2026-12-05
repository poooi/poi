const HEX_COLOR = /^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i
const RGB_COLOR =
  /^rgba?\(\s*(\d{1,3})\s*(?:,|\s)\s*(\d{1,3})\s*(?:,|\s)\s*(\d{1,3})(?:\s*(?:,|\/)\s*[\d.]+%?)?\s*\)$/i

// Local replacement for polished's `rgba(color, alpha)`. It accepts the hex
// and rgb(a) forms used by the Blueprint theme palette; the alpha argument
// replaces any alpha already present in the color, matching polished.
export const rgba = (color: string, alpha: number): string => {
  const hex = HEX_COLOR.exec(color.trim())
  if (hex) {
    const digits = hex[1].length <= 4 ? [...hex[1]].map((digit) => digit + digit).join('') : hex[1]
    const red = parseInt(digits.slice(0, 2), 16)
    const green = parseInt(digits.slice(2, 4), 16)
    const blue = parseInt(digits.slice(4, 6), 16)
    return `rgba(${red},${green},${blue},${alpha})`
  }

  const rgb = RGB_COLOR.exec(color.trim())
  if (rgb) {
    return `rgba(${parseInt(rgb[1], 10)},${parseInt(rgb[2], 10)},${parseInt(rgb[3], 10)},${alpha})`
  }

  throw new Error(`Unsupported color: ${color}`)
}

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
