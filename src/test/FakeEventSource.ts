/** Controllable stand-in for the browser EventSource. Install with `vi.stubGlobal('EventSource', FakeEventSource)`. */
export class FakeEventSource {
  static instances: FakeEventSource[] = []
  static CLOSED = 2
  static reset() {
    FakeEventSource.instances = []
  }
  static get last() {
    return FakeEventSource.instances[FakeEventSource.instances.length - 1]
  }
  readyState = 1
  listeners = new Map<string, (e: MessageEvent<string>) => void>()
  onopen: (() => void) | null = null
  onerror: (() => void) | null = null
  closed = false
  url: string
  init?: { withCredentials: boolean }
  constructor(url: string, init?: { withCredentials: boolean }) {
    this.url = url
    this.init = init
    FakeEventSource.instances.push(this)
  }
  addEventListener(type: string, fn: (e: MessageEvent<string>) => void) {
    this.listeners.set(type, fn)
  }
  close() {
    this.closed = true
    this.readyState = 2
  }
  open() {
    this.onopen?.()
  }
  emit(type: string, data: object) {
    this.listeners.get(type)?.({ data: JSON.stringify(data) } as MessageEvent<string>)
  }
  fail(closed = false) {
    if (closed) this.readyState = 2
    this.onerror?.()
  }
}
