declare module 'remarkable' {
  interface Options {
    html?: boolean
    linkTarget?: string
    [key: string]: unknown
  }

  class Remarkable {
    constructor(options?: Options)
    render(source: string): string
  }

  export = Remarkable
}
