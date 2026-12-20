import { readFile } from 'node:fs/promises'
import type { Page } from '@playwright/test'
import { expect, openSettings, test } from './fixtures.ts'

const library = (page: Page) => page.getByRole('list', { name: 'Songs in this browser' })
const rows = (page: Page) => library(page).getByRole('listitem')
const parts = (page: Page) => page.getByRole('list', { name: /^Parts, / })

async function loadDemo(page: Page, name: string) {
  await page.getByRole('button', { name: 'Load demo' }).click()
  await page.getByRole('menuitem', { name }).click()
}

async function rename(page: Page, from: string, to: string) {
  await library(page)
    .getByRole('button', { name: `Rename ${from}`, exact: true })
    .click()
  const field = library(page).getByRole('textbox', { name: 'Song name' })
  await field.fill(to)
  await field.press('Enter')
}

async function actions(page: Page, song: string, item: 'Duplicate' | 'Delete') {
  await library(page)
    .getByRole('button', { name: `Actions for ${song}`, exact: true })
    .click()
  await page.getByRole('menuitem', { name: item }).click()
}

async function download(page: Page, button: string) {
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: button, exact: true }).click(),
  ])
  return { name: file.suggestedFilename(), text: await readFile(await file.path(), 'utf8') }
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await openSettings(page)
})

test('a demo opens as a copy that keeps its edits, and opening it again gives a pristine second copy', async ({
  page,
}) => {
  await loadDemo(page, 'Korobeiniki')
  await expect(parts(page)).toHaveAccessibleName('Parts, 32 bars')
  await expect(rows(page)).toHaveCount(1)
  await expect(library(page).getByText('Korobeiniki (copy)')).toBeVisible()

  await parts(page).getByRole('button', { name: 'Rename Bridge' }).click()
  const field = parts(page).getByRole('textbox', { name: 'Part name' })
  await field.fill('Bridge edited')
  await field.press('Enter')
  await expect(parts(page).getByRole('button', { name: 'Rename Bridge edited' })).toBeVisible()
  await rename(page, 'Korobeiniki (copy)', 'My Korobeiniki')

  await loadDemo(page, 'Korobeiniki')
  await expect(rows(page)).toHaveCount(2)
  await expect(parts(page).getByRole('button', { name: 'Rename Bridge', exact: true })).toBeVisible()
  await expect(parts(page).getByRole('button', { name: 'Rename Bridge edited' })).toHaveCount(0)
  await expect(rows(page).filter({ hasText: 'My Korobeiniki' })).toHaveCount(1)

  await page.reload()
  await openSettings(page)
  await expect(rows(page)).toHaveCount(2)
  await expect(parts(page).getByRole('button', { name: 'Rename Bridge', exact: true })).toBeVisible()

  await library(page).getByRole('button', { name: 'Open My Korobeiniki' }).click()
  await expect(parts(page).getByRole('button', { name: 'Rename Bridge edited' })).toBeVisible()
  await expect(rows(page).filter({ hasText: 'My Korobeiniki' }).getByText('Open', { exact: true })).toBeVisible()
})

test('a new song, a duplicate and a delete', async ({ page }) => {
  await loadDemo(page, 'Korobeiniki')
  await expect(rows(page)).toHaveCount(1)

  await actions(page, 'Korobeiniki (copy)', 'Duplicate')
  await expect(rows(page)).toHaveCount(2)
  await expect(library(page).getByText('Korobeiniki (copy) (copy)')).toBeVisible()

  await page.getByRole('button', { name: 'New song' }).click()
  await expect(rows(page)).toHaveCount(3)
  await expect(library(page).getByText('Untitled song')).toBeVisible()
  await expect(parts(page)).toHaveCount(0)

  await actions(page, 'Untitled song', 'Delete')
  await page.getByRole('button', { name: 'Delete song' }).click()
  await expect(rows(page)).toHaveCount(2)
  await expect(library(page).getByText('Untitled song')).toHaveCount(0)
  await expect(parts(page)).toHaveAccessibleName('Parts, 32 bars')

  await actions(page, 'Korobeiniki (copy) (copy)', 'Delete')
  await page.getByRole('button', { name: 'Delete song' }).click()
  await actions(page, 'Korobeiniki (copy)', 'Delete')
  await page.getByRole('button', { name: 'Delete song' }).click()
  await expect(rows(page)).toHaveCount(0)
})

test('export all gives one file that imports back as new songs', async ({ page }) => {
  await loadDemo(page, 'Korobeiniki')
  await actions(page, 'Korobeiniki (copy)', 'Duplicate')
  await expect(rows(page)).toHaveCount(2)

  const all = await download(page, 'Export all')
  expect(all.name).toBe('music-generator-library.json')
  const file = JSON.parse(all.text)
  expect(file.format).toBe('music-generator-library')
  expect(file.songs).toHaveLength(2)

  await page.getByLabel('Song file').setInputFiles({
    name: all.name,
    mimeType: 'application/json',
    buffer: Buffer.from(all.text),
  })
  await expect(page.getByText('Added 2 songs to the library.')).toBeVisible()
  await expect(rows(page)).toHaveCount(4)

  const single = await download(page, 'Export song')
  expect(single.name).toBe('korobeiniki-copy.json')
  await page.getByLabel('Song file').setInputFiles({
    name: single.name,
    mimeType: 'application/json',
    buffer: Buffer.from(single.text),
  })
  await expect(page.getByText('Added 1 song to the library.')).toBeVisible()
  await expect(rows(page)).toHaveCount(5)
})

test('a file that is not a song is refused and nothing changes', async ({ page }) => {
  await loadDemo(page, 'Korobeiniki')
  await page.getByLabel('Song file').setInputFiles({
    name: 'nope.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"nope"'),
  })
  await expect(page.getByRole('alert').filter({ hasText: 'not valid JSON' })).toBeVisible()
  await expect(rows(page)).toHaveCount(1)
})
