declare module 'remarkable' {
  interface Options {
    html?: boolean
    linkTarget?: string
    [key: string]: unknown
  }

  export class Remarkable {
    constructor(options?: Options)
    render(source: string): string
  }
}
