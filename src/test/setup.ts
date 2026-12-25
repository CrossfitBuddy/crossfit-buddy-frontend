import '@testing-library/jest-dom/vitest'
import { act, cleanup } from '@testing-library/react'
import { afterAll, afterEach } from 'vitest'

afterEach(() => {
  cleanup()
})

afterAll(async () => {
  // Ant Design очищает ошибки формы через 10 мс даже после размонтирования.
  await act(async () => {
    await new Promise<void>((resolve) => window.setTimeout(resolve, 10))
    // Даём React обработать отложенные обновления до закрытия jsdom.
    await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()))
  })
})

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }),
})

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}

window.ResizeObserver = ResizeObserverMock

window.scrollTo = () => {}
