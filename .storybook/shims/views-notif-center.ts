interface NotifyOptions {
  title?: string | ((args: unknown) => string)
  message?: string | ((args: unknown) => string)
  type?: string
  args?: unknown
}

const resolveText = (value: NotifyOptions['message'], args: unknown): string | undefined => {
  if (typeof value === 'function') return value(args)
  return value
}

const notifCenter = {
  notify: (options: NotifyOptions = {}) => {
    const title = resolveText(options.title, options.args) ?? 'poi'
    const message = resolveText(options.message, options.args)
    console.info(`[storybook notification] ${title}${message ? `: ${message}` : ''}`)
  },
}

window.notify = (message, options) => {
  notifCenter.notify({ ...options, message })
}

export default notifCenter
