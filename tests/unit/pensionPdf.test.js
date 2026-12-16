import zh from '@/locales/zh.json'
import en from '@/locales/en.json'
import { PDF_FONT_NAME, renderPensionPdf, wrapPdfText } from '@/utils/pensionPdf'

const makeT =
  (messages) =>
  (key, params = {}) => {
    const value = key.split('.').reduce((node, part) => (node ? node[part] : undefined), messages)
    if (typeof value !== 'string') return key
    return value.replace(/\{(\w+)\}/g, (_, name) =>
      params[name] === undefined ? `{${name}}` : String(params[name])
    )
  }

const createFakePdf = ({ pageWidth = 595, pageHeight = 842, charWidth = 5 } = {}) => {
  let currentPage = 1
  const pdf = {
    internal: { pageSize: { getWidth: () => pageWidth, getHeight: () => pageHeight } },
    fontSize: 10,
    calls: [],
    setFont: vi.fn((name, style) => {
      pdf.font = `${name}:${style}`
    }),
    setFontSize: vi.fn((size) => {
      pdf.fontSize = size
    }),
    setTextColor: vi.fn(),
    setFillColor: vi.fn(),
    setDrawColor: vi.fn(),
    setLineWidth: vi.fn(),
    rect: vi.fn(),
    line: vi.fn(),
    text: vi.fn((text, x, y, options) => {
      pdf.calls.push({ page: currentPage, text, x, y, options, size: pdf.fontSize })
    }),
    addPage: vi.fn(() => {
      currentPage += 1
    }),
    setPage: vi.fn((page) => {
      currentPage = page
    }),
    getNumberOfPages: vi.fn(() => currentPage),
    getTextWidth: vi.fn((text) => String(text).length * charWidth * (pdf.fontSize / 10)),
  }
  return pdf
}

const makeSnapshot = () => ({
  region: 'shanghai',
  version: '2026',
  averageSalary: 8000,
  indexedSalary: null,
  contributionYears: 30,
  personalAccountBalance: 120000,
  retirementAge: 60,
  transitionYears: 0,
  virtualAccountAmount: 12000,
  result: {
    total: 3363.31,
    basePension: 2400,
    personalPension: 863.31,
    transitionPension: 0,
    virtualAccountPension: 100,
    months: 139,
    indexedSalary: 8000,
    factors: {
      basePensionFactor: 0.01,
      transitionPensionFactor: 0.012,
      transitionCoverage: 1,
      virtualAccountDivisor: 120,
      transitionBase: 'average',
    },
  },
  estimateRange: { low: 3196.98, high: 3529.64 },
  ruleMeta: { updatedAt: '2026-12', outdated: false },
})

describe('pensionPdf', () => {
  test('中文报告包含标题、合计、分项、公式、规则说明、生成时间与页脚', () => {
    const pdf = createFakePdf()
    const t = makeT(zh)
    const pages = renderPensionPdf(pdf, {
      snapshot: makeSnapshot(),
      t,
      regionLabel: (region) => zh.regions[region] || region,
      formatAmount: (value) => Number(value).toFixed(2),
      calculationSteps: [{ text: '基础养老金 = 测试步骤' }],
      exportedAt: '2026/12/16 16:00:00',
    })

    expect(pages).toBe(1)
    expect(pdf.setFont).toHaveBeenCalledWith(PDF_FONT_NAME, 'normal')
    const allText = pdf.calls.map((call) => call.text).join('\n')
    expect(allText).toContain('计算结果')
    expect(allText).toContain('生成时间：2026/12/16 16:00:00')
    expect(allText).toContain('预计每月养老金')
    expect(allText).toContain('3363.31 元')
    expect(allText).toContain('粗估参考区间：约 3196.98 ~ 3529.64 元/月')
    expect(allText).toContain('基础养老金')
    expect(allText).toContain('个人账户养老金')
    expect(allText).toContain('过渡性养老金')
    expect(allText).toContain('虚账实记养老金')
    expect(allText).toContain('计发月数')
    expect(allText).toContain('139 个月')
    expect(allText).toContain('60 岁')
    expect(allText).toContain('基础养老金 = 测试步骤')
    expect(allText).toContain('适用规则：上海 · 2026 年')
    expect(allText).toContain('规则更新时间：2026-12')
    expect(allText).toContain(zh.assumption2)
    expect(allText).toContain(zh.disclaimer)
    expect(allText).toContain('1 / 1')
    expect(pdf.line).toHaveBeenCalled()
  })

  test('英文报告使用英文文案，重庆不输出虚账实记行', () => {
    const pdf = createFakePdf()
    const t = makeT(en)
    const snapshot = makeSnapshot()
    snapshot.region = 'chongqing'
    snapshot.result.virtualAccountPension = 0
    renderPensionPdf(pdf, {
      snapshot,
      t,
      regionLabel: (region) => en.regions[region] || region,
      formatAmount: (value) => Number(value).toFixed(2),
      calculationSteps: [{ text: 'Base pension = test step' }],
      exportedAt: '12/16/2026, 4:00:00 PM',
    })

    const allText = pdf.calls.map((call) => call.text).join('\n')
    expect(allText).toContain('Result')
    expect(allText).toContain('Estimated monthly pension')
    expect(allText).toContain('3363.31 CNY')
    expect(allText).toContain('Base pension')
    expect(allText).not.toContain('Virtual-account pension')
    expect(allText).toContain('Rules used: Chongqing · 2026')
    expect(allText.replace(/\s+/g, ' ')).toContain(en.disclaimer)
    expect(allText).toContain('1 / 1')
  })

  test('长内容自动分页，页脚写入页码且不把行拆到页外', () => {
    const pdf = createFakePdf({ charWidth: 80 })
    const snapshot = makeSnapshot()
    snapshot.ruleMeta = { updatedAt: '2023-12', outdated: true }
    const pages = renderPensionPdf(pdf, {
      snapshot,
      t: makeT(zh),
      regionLabel: (region) => zh.regions[region] || region,
      formatAmount: (value) => Number(value).toFixed(2),
      calculationSteps: [{ text: '公式一'.repeat(20) }, { text: '公式二'.repeat(20) }],
      exportedAt: '2026/12/16 16:00:00',
    })

    expect(pages).toBeGreaterThan(1)
    expect(pdf.addPage).toHaveBeenCalled()
    expect(pdf.setPage).toHaveBeenCalled()
    const pageLabels = pdf.calls
      .map((call) => call.text)
      .filter((text) => /^\d+ \/ \d+$/.test(text))
    expect(pageLabels).toContain(`1 / ${pages}`)
    expect(pageLabels).toContain(`${pages} / ${pages}`)
    const allText = pdf.calls.map((call) => call.text).join('')
    expect(allText).toContain('该规则年份可能已过时')
  })

  test('wrapPdfText 支持中文折行、保留显式换行并尽量不拆英文单词', () => {
    const pdf = createFakePdf({ charWidth: 5 })
    const lines = wrapPdfText(pdf, '一二三四五六七八九十一二三四五六七八九十一二', 100)
    expect(lines).toHaveLength(2)
    expect(lines[0]).toHaveLength(20)
    expect(lines[1]).toBe('一二')

    expect(wrapPdfText(pdf, '第一行\n第二行', 200)).toEqual(['第一行', '第二行'])
    expect(wrapPdfText(pdf, '第一行\n第二行', 200)).toEqual(['第一行', '第二行'])
    expect(wrapPdfText(pdf, 'hello world', 25)).toEqual(['hello', 'world'])
    expect(wrapPdfText(pdf, '', 100)).toEqual([''])
  })

  test('wrapPdfText 对超过行宽的单 token 强制按字符断行', () => {
    const pdf = createFakePdf({ charWidth: 5 })
    const longToken = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
    const lines = wrapPdfText(pdf, longToken, 25)
    expect(lines).toEqual(['ABCDE', 'FGHIJ', 'KLMNO', 'PQRST', 'UVWXY', 'Z'])
    expect(lines.every((line) => pdf.getTextWidth(line) <= 25)).toBe(true)

    const afterWord = wrapPdfText(pdf, `hi ${longToken}`, 25)
    expect(afterWord).toEqual(['hi', 'ABCDE', 'FGHIJ', 'KLMNO', 'PQRST', 'UVWXY', 'Z'])
  })
})
