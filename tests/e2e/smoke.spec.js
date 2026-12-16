import fs from 'node:fs'
import { expect, test } from '@playwright/test'

const NARROW_WIDTHS = [320, 375, 414]

for (const width of NARROW_WIDTHS) {
  test(`窄屏 ${width}px：无横向溢出且结果与操作区完整可见`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/')

    await expect(page.locator('h1')).toHaveText('养老金估算与方案对比')
    await page.locator('form button[type="submit"]').click()
    await expect(page.locator('.result')).toContainText('3263.31')

    const layout = await page.evaluate(() => {
      const offenders = [...document.querySelectorAll('body *')]
        .filter((element) => {
          const rect = element.getBoundingClientRect()
          return (
            rect.width > 0 &&
            rect.height > 0 &&
            (rect.right > window.innerWidth + 1 || rect.left < -1)
          )
        })
        .slice(0, 5)
        .map((element) => ({
          tag: element.tagName,
          className: typeof element.className === 'string' ? element.className : '',
          left: Math.round(element.getBoundingClientRect().left),
          right: Math.round(element.getBoundingClientRect().right),
        }))
      return {
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        offenders,
      }
    })

    expect(layout.offenders).toEqual([])
    expect(layout.scrollWidth).toBeLessThanOrEqual(layout.innerWidth)
    await expect(page.locator('.result .actions')).toBeVisible()
    await expect(page.locator('.saved-section')).toBeVisible()

    const visualDir = process.env.PLAYWRIGHT_VISUAL_DIR
    if (visualDir) {
      await page.screenshot({
        path: `${visualDir}/pension-${width}.png`,
        fullPage: true,
      })
    }
  })
}

test('计算结果与导出按钮在浏览器内可用，且语言切换同步页面信息', async ({ page }) => {
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })

  await page.goto('/')
  await expect(page.locator('label[for="virtualAccountAmount"]')).toContainText('上海虚账实记总额')
  await page.locator('#virtualAccountAmount').fill('12000')
  await page.locator('form button[type="submit"]').click()
  await expect(page.locator('.result')).toContainText('3363.31')
  await expect(page.locator('.result')).toContainText('虚账实记养老金')
  await expect(page.locator('[aria-live="polite"] .result')).toBeVisible()

  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出图片' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('pension-result.png')
  await expect(page.locator('.export-meta')).toBeVisible()

  const pdfDownloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出 PDF' }).click()
  const pdfDownload = await pdfDownloadPromise
  expect(pdfDownload.suggestedFilename()).toBe('pension-result.pdf')
  const pdfPath = await pdfDownload.path()
  const pdfBytes = fs.readFileSync(pdfPath)
  expect(pdfBytes.subarray(0, 5).toString()).toBe('%PDF-')
  // 文本化 PDF 不应包含整页截图图片对象
  expect(pdfBytes.toString('latin1')).not.toContain('/Subtype /Image')

  await page.getByRole('button', { name: 'English' }).click()
  await expect(page.locator('h1')).toHaveText('Pension Estimator & Plan Comparison')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.locator('label[for="virtualAccountAmount"]')).toContainText(
    'Shanghai virtual-account amount'
  )
  expect(errors).toEqual([])
})
