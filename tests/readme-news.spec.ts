import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import { expect, it } from 'vitest'

it('shows the two newest updates and keeps older entries individually expandable in both READMEs', () => {
  const editions = ['README.md', 'README.en.md'].map(file => {
    const text = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
    const news = JSDOM.fragment(text).querySelector('#news + table td')
    const entries = [...(news?.querySelectorAll<HTMLDetailsElement>(':scope > details') ?? [])]
    expect(entries.length, file).toBeGreaterThanOrEqual(2)
    expect(news?.querySelector(':scope > :not(details, hr)'), file).toBeNull()
    const headings = entries.map((entry, index) => {
      const title = entry.querySelector(':scope > summary')?.textContent ?? ''
      expect(title, file).toMatch(/^\d{4}-\d{2}-\d{2} · v/u)
      expect(entry.open, `${file}: ${title}`).toBe(index < 2)
      expect(entry.querySelector(':scope > summary ~ *')?.textContent?.trim(), title).toBeTruthy()
      return title.split(' · ').slice(0, 2).join(' · ')
    })
    const dates = headings.map(heading => heading.slice(0, 10))
    expect(dates, file).toEqual([...dates].sort().reverse())
    return headings
  })
  expect(editions[1]).toEqual(editions[0])
})
