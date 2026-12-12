import '@testing-library/jest-dom/vitest'
import { act, cleanup } from '@testing-library/react'
import { afterAll, afterEach } from 'vitest'

afterEach(() => {
  cleanup()
})

// Ant Design Form delays clearing validation messages by 10 ms.
// Flush the resulting React work before jsdom removes window.
afterAll(async () => {
  await act(async () => {
    await new Promise<void>((resolve) => setTimeout(resolve, 10))
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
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
