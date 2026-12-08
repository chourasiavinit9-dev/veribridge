import { act, renderHook } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import RootLayout from '@/app/layout'
import { useAttachmentInput } from '@/hooks/useAttachmentInput'

describe('root layout', () => {
  const html = renderToStaticMarkup(
    <RootLayout>
      <p>page content</p>
    </RootLayout>,
  )
  const page = new DOMParser().parseFromString(html, 'text/html')

  it('declares English and puts the skip link first, pointing at the main landmark', () => {
    expect(page.documentElement.getAttribute('lang')).toBe('en')
    const first = page.body.firstElementChild
    expect(first?.tagName).toBe('A')
    expect(first?.getAttribute('href')).toBe('#main-content')
    expect(page.querySelector('main#main-content')?.textContent).toBe('page content')
  })

  it('keeps the header before the main content and the emergency note in the footer', () => {
    const landmarks = [...page.body.children].map((element) => element.tagName)
    expect(landmarks).toEqual(['A', 'HEADER', 'MAIN', 'FOOTER'])
    const footer = page.querySelector('footer')?.textContent
    expect(footer).toBe(
      'VeriBridge is a decision aid, not a doctor or emergency service. In danger, call 112 first. ' +
        'Inputs are not stored.',
    )
  })
})

describe('attachment input state', () => {
  it('ignores a change event that carries no file', async () => {
    const onChange = vi.fn()
    const { result } = renderHook(() => useAttachmentInput('image', onChange))
    await act(() => result.current.onFile({ target: { files: null } }))
    expect(onChange).not.toHaveBeenCalled()
    expect(result.current.error).toBe('')
  })

  it('clears the attachment even before the file input is mounted', () => {
    const onChange = vi.fn()
    const { result } = renderHook(() => useAttachmentInput('audio', onChange))
    act(() => result.current.remove())
    expect(onChange).toHaveBeenCalledWith(undefined)
  })
})
