import constantData from '../assets/data/constant.json'

export interface ThanksToEntry {
  name: string
  link: string
  avatar: string
  description: string
  extraCSS?: React.CSSProperties
}

export interface Constant {
  thanksTo: ThanksToEntry[]
}

// Static JSON: the main process no longer loads CSON just for this table.
const constant: Constant = constantData

export default constant
