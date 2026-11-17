import { describe, expect, it, vi } from 'vitest'
import { Platform, type ClubResult } from '@/lib/types'
import type { ProvidersResult } from '@/lib/search'
import { searchCourtsInput, type SearchCourtsInput } from '@/features/mcp/search-courts-input'
import { runSearchCourts } from '@/features/mcp/run-search-courts'

const a: ClubResult = {
  id: 'a',
  clubName: 'Club a',
  platform: Platform.Tenis4u,
  slots: [{ from: '10:00', to: '12:00' }],
  daySlots: [],
  bookingUrl: 'https://example.com/a',
}

const input = (over: Partial<SearchCourtsInput> & { dates: string[] }): SearchCourtsInput =>
  searchCourtsInput.parse(over)
const searchReturning = (r: ProvidersResult) => vi.fn().mockResolvedValue(r)

describe('searchCourtsInput', () => {
  it('applies defaults', () => {
    expect(searchCourtsInput.parse({ dates: ['2026-11-21'] })).toEqual({
      dates: ['2026-11-21'],
      from: '07:00',
      to: '23:00',
      forMinutes: 60,
      favoritesOnly: false,
    })
  })

  it('accepts 90 and 120 minutes', () => {
    expect(searchCourtsInput.parse({ dates: ['2026-11-21'], forMinutes: 90 }).forMinutes).toBe(90)
    expect(searchCourtsInput.parse({ dates: ['2026-11-21'], forMinutes: 120 }).forMinutes).toBe(120)
  })

  it.each([
    ['no dates', { dates: [] }],
    ['more than 7 dates', { dates: Array(8).fill('2026-11-21') }],
    ['a malformed date', { dates: ['21-11-2026'] }],
    ['a duration not offered', { dates: ['2026-11-21'], forMinutes: 45 }],
    ['a malformed time', { dates: ['2026-11-21'], from: '7:00' }],
    ['from after to', { dates: ['2026-11-21'], from: '20:00', to: '18:00' }],
    ['from equal to to', { dates: ['2026-11-21'], from: '18:00', to: '18:00' }],
  ])('rejects %s', (_name, bad) => {
    expect(searchCourtsInput.safeParse(bad).success).toBe(false)
  })
})

describe('runSearchCourts', () => {
  it('searches each date once, in date order, with the window', async () => {
    const search = searchReturning({ results: [], failed: [] })
    const out = await runSearchCourts(input({ dates: ['2026-11-22', '2026-11-21', '2026-11-22'] }), {
      search,
      favorites: async () => new Set(),
    })
    expect(search).toHaveBeenCalledTimes(2)
    expect(search).toHaveBeenCalledWith({ date: '2026-11-21', from: '07:00', to: '23:00', forMinutes: 60 })
    expect(search).toHaveBeenCalledWith({ date: '2026-11-22', from: '07:00', to: '23:00', forMinutes: 60 })
    expect(out.days.map((d) => d.date)).toEqual(['2026-11-21', '2026-11-22'])
    expect(out.days.map((d) => d.weekday)).toEqual(['Saturday', 'Sunday'])
    expect(out.favoritesUnavailable).toBe(false)
  })

  it('loads favorites once for many dates and marks them', async () => {
    const favorites = vi.fn().mockResolvedValue(new Set(['tenis4u:a']))
    const out = await runSearchCourts(input({ dates: ['2026-11-21', '2026-11-22'] }), {
      search: searchReturning({ results: [a], failed: [] }),
      favorites,
    })
    expect(favorites).toHaveBeenCalledTimes(1)
    expect(out.days.every((d) => d.clubs[0].isFavorite)).toBe(true)
  })

  it('passes failed providers through per day', async () => {
    const out = await runSearchCourts(input({ dates: ['2026-11-21'] }), {
      search: searchReturning({ results: [], failed: ['twojtennis'] }),
      favorites: async () => new Set(),
    })
    expect(out.days[0].failedProviders).toEqual(['twojtennis'])
  })

  it('favorites unavailable → flag set, nothing marked', async () => {
    const out = await runSearchCourts(input({ dates: ['2026-11-21'] }), {
      search: searchReturning({ results: [a], failed: [] }),
      favorites: async () => null,
    })
    expect(out.favoritesUnavailable).toBe(true)
    expect(out.days[0].clubs).toHaveLength(1)
    expect(out.days[0].clubs[0].isFavorite).toBe(false)
  })

  it('favorites unavailable + favoritesOnly → empty clubs, flag set', async () => {
    const out = await runSearchCourts(input({ dates: ['2026-11-21', '2026-11-22'], favoritesOnly: true }), {
      search: searchReturning({ results: [a], failed: [] }),
      favorites: async () => null,
    })
    expect(out.favoritesUnavailable).toBe(true)
    expect(out.days.map((d) => d.clubs)).toEqual([[], []])
  })
})
