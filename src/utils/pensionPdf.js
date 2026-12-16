/**
 * 养老金结果 PDF 文本排版。
 * 使用嵌入的 Noto Sans SC 子集字体直接写入文字（非截图切片），
 * 结果可选中、可检索，长内容按行/块自动分页。
 */
export const PDF_FONT_NAME = 'NotoSansSC'
export const PDF_FONT_FILE = 'NotoSansSC-Subset.ttf'

const COLORS = {
  ink: [17, 24, 39],
  body: [55, 65, 81],
  muted: [107, 114, 128],
  accent: [29, 78, 216],
  total: [220, 38, 38],
  border: [229, 231, 235],
  boxFill: [239, 246, 255],
  rangeFill: [249, 250, 251],
  warning: [180, 83, 9],
}

const normalizeText = (value) => (value === null || value === undefined ? '' : String(value))

/** 按当前字体度量逐字/逐词折行；适合中英文混排，避免依赖 jsPDF 的分词策略 */
export const wrapPdfText = (pdf, text, maxWidth) => {
  const source = normalizeText(text)
  if (!source) return ['']
  const lines = []
  let line = ''
  // 英文单词/数字串尽量不拆开，其余（含中文）按字符折行
  const tokens = source.match(/[A-Za-z0-9%.,:;!?/()\-+×÷]+|\s+|[\s\S]/g) || []
  const pushLine = () => {
    lines.push(line.trimEnd())
    line = ''
  }
  const appendBrokenToken = (token) => {
    for (const char of token) {
      if (line && pdf.getTextWidth(line + char) > maxWidth) pushLine()
      line += char
    }
  }
  for (const token of tokens) {
    if (token === '\n') {
      pushLine()
      continue
    }
    if (!line && /^\s+$/.test(token)) continue
    if (!line && token.length > 1 && pdf.getTextWidth(token) > maxWidth) {
      appendBrokenToken(token.trimStart())
      continue
    }
    const candidate = line + token
    if (line && pdf.getTextWidth(candidate) > maxWidth) {
      pushLine()
      const trimmed = token.trimStart()
      if (trimmed && pdf.getTextWidth(trimmed) > maxWidth) {
        appendBrokenToken(trimmed)
      } else {
        line = trimmed
      }
    } else {
      line = candidate
    }
  }
  if (line || lines.length === 0) lines.push(line.trimEnd())
  return lines
}

/**
 * 在已注册字体的 jsPDF 实例上绘制结果报告。
 * 返回页数，便于调用方测试与后续扩展。
 */
export const renderPensionPdf = (pdf, options) => {
  const {
    snapshot,
    t,
    regionLabel = (region) => region,
    formatAmount = (value) => Number(value).toFixed(2),
    calculationSteps = [],
    exportedAt = '',
  } = options
  const { result, ruleMeta } = snapshot

  const pageWidth = pdf.internal.pageSize.getWidth()
  const pageHeight = pdf.internal.pageSize.getHeight()
  const margin = 40
  const contentWidth = pageWidth - margin * 2

  pdf.setFont(PDF_FONT_NAME, 'normal')

  // 先量出底部免责声明高度，所有正文都避开页脚区域
  pdf.setFontSize(7.5)
  const footerLines = wrapPdfText(pdf, t('disclaimer'), contentWidth - 52)
  const footerHeight = 16 + footerLines.length * 9
  const contentBottom = pageHeight - margin - footerHeight
  let y = margin

  const ensureSpace = (height) => {
    if (y + height > contentBottom) {
      pdf.addPage()
      y = margin
    }
  }

  const addParagraph = (text, { size = 9, color = COLORS.body, lineHeight, indent = 0 } = {}) => {
    const lh = lineHeight ?? size * 1.55
    pdf.setFontSize(size)
    pdf.setTextColor(...color)
    const lines = wrapPdfText(pdf, text, contentWidth - indent)
    for (const line of lines) {
      ensureSpace(lh)
      pdf.text(line, margin + indent, y + size * 0.9)
      y += lh
    }
  }

  const addBullet = (text, { size = 9, color = COLORS.body, lineHeight } = {}) => {
    const lh = lineHeight ?? size * 1.55
    pdf.setFontSize(size)
    pdf.setTextColor(...color)
    const lines = wrapPdfText(pdf, `• ${normalizeText(text)}`, contentWidth - 8)
    for (let index = 0; index < lines.length; index += 1) {
      ensureSpace(lh)
      const line = index === 0 ? lines[index] : `  ${lines[index]}`
      pdf.text(line, margin + 4, y + size * 0.9)
      y += lh
    }
  }

  const addSectionTitle = (text) => {
    ensureSpace(28)
    pdf.setFontSize(12)
    pdf.setTextColor(...COLORS.ink)
    pdf.text(normalizeText(text), margin, y + 10)
    y += 15
    pdf.setDrawColor(...COLORS.border)
    pdf.setLineWidth(0.6)
    pdf.line(margin, y, pageWidth - margin, y)
    y += 9
  }

  // 标题与生成时间
  pdf.setFontSize(18)
  pdf.setTextColor(...COLORS.ink)
  pdf.text(normalizeText(t('resultTitle')), margin, y + 15)
  y += 24
  if (exportedAt) {
    addParagraph(t('exportGeneratedAt', { time: exportedAt }), {
      size: 8.5,
      color: COLORS.muted,
    })
  }
  y += 6

  // 合计卡片
  const totalBoxHeight = 44
  ensureSpace(totalBoxHeight + 8)
  pdf.setFillColor(...COLORS.boxFill)
  pdf.rect(margin, y, contentWidth, totalBoxHeight, 'F')
  pdf.setFontSize(10)
  pdf.setTextColor(...COLORS.body)
  pdf.text(normalizeText(t('resultTotal')), margin + 12, y + 17)
  pdf.setFontSize(20)
  pdf.setTextColor(...COLORS.total)
  pdf.text(
    `${formatAmount(result.total)} ${normalizeText(t('yuan'))}`,
    pageWidth - margin - 12,
    y + 28,
    { align: 'right' }
  )
  y += totalBoxHeight + 10

  // 粗估区间
  if (snapshot.estimateRange) {
    const rangeLabel = t('rangeLabel', {
      low: formatAmount(snapshot.estimateRange.low),
      high: formatAmount(snapshot.estimateRange.high),
    })
    const rangeHelp = t('rangeHelp')
    pdf.setFontSize(9.5)
    const rangeLines = wrapPdfText(pdf, rangeLabel, contentWidth - 16)
    pdf.setFontSize(8.5)
    const helpLines = wrapPdfText(pdf, rangeHelp, contentWidth - 16)
    const boxHeight = 12 + rangeLines.length * 14 + helpLines.length * 12
    ensureSpace(boxHeight + 8)
    pdf.setFillColor(...COLORS.rangeFill)
    pdf.rect(margin, y, contentWidth, boxHeight, 'F')
    let rangeY = y + 8
    pdf.setTextColor(...COLORS.body)
    pdf.setFontSize(9.5)
    for (const line of rangeLines) {
      pdf.text(line, margin + 8, rangeY + 9)
      rangeY += 14
    }
    pdf.setTextColor(...COLORS.muted)
    pdf.setFontSize(8.5)
    for (const line of helpLines) {
      pdf.text(line, margin + 8, rangeY + 8)
      rangeY += 12
    }
    y += boxHeight + 10
  }

  // 分项明细
  const rows = [
    [t('basePension'), `${formatAmount(result.basePension)} ${t('yuan')}`],
    [t('personalPension'), `${formatAmount(result.personalPension)} ${t('yuan')}`],
    [t('transitionPension'), `${formatAmount(result.transitionPension)} ${t('yuan')}`],
  ]
  if (snapshot.region === 'shanghai') {
    rows.push([
      t('virtualAccountPension'),
      `${formatAmount(result.virtualAccountPension)} ${t('yuan')}`,
    ])
  }
  rows.push(
    [t('monthsUsed'), `${result.months} ${t('unit.month')}`],
    [t('retirementAge'), `${snapshot.retirementAge ?? ''} ${t('unit.age')}`],
    [t('indexedSalaryUsed'), `${formatAmount(result.indexedSalary)} ${t('yuan')}`]
  )

  for (const [label, value] of rows) {
    ensureSpace(20)
    pdf.setFontSize(9.5)
    pdf.setTextColor(...COLORS.body)
    pdf.text(normalizeText(label), margin, y + 12)
    pdf.setTextColor(...COLORS.ink)
    pdf.text(normalizeText(value), pageWidth - margin, y + 12, { align: 'right' })
    pdf.setDrawColor(...COLORS.border)
    pdf.setLineWidth(0.5)
    pdf.line(margin, y + 18, pageWidth - margin, y + 18)
    y += 20
  }
  y += 12

  // 计算过程
  addSectionTitle(t('formulaTitle'))
  for (const step of calculationSteps) {
    addBullet(typeof step === 'string' ? step : step.text)
  }
  y += 8

  // 计算依据与假设
  addSectionTitle(t('ruleInfoTitle'))
  const metaItems = [
    t('ruleVersionUsed', {
      region: regionLabel(snapshot.region),
      version: snapshot.version,
    }),
    t('ruleUpdatedAt', { date: ruleMeta?.updatedAt ?? '' }),
    t('ruleSource'),
    t('assumption1'),
    t('assumption2'),
    t('assumption3'),
  ]
  for (const item of metaItems) {
    addBullet(item, { size: 8.8, color: COLORS.body })
  }
  if (ruleMeta?.outdated) {
    y += 4
    addParagraph(t('ruleOutdatedNote'), {
      size: 8.8,
      color: COLORS.warning,
    })
  }

  // 页脚：免责声明 + 页码
  const totalPages = pdf.getNumberOfPages()
  const footerTop = pageHeight - margin - footerHeight
  for (let page = 1; page <= totalPages; page += 1) {
    pdf.setPage(page)
    pdf.setFont(PDF_FONT_NAME, 'normal')
    pdf.setFontSize(7.5)
    pdf.setTextColor(...COLORS.muted)
    pdf.setDrawColor(...COLORS.border)
    pdf.setLineWidth(0.5)
    pdf.line(margin, footerTop, pageWidth - margin, footerTop)
    footerLines.forEach((line, index) => {
      pdf.text(line, margin, footerTop + 10 + index * 9)
    })
    pdf.text(`${page} / ${totalPages}`, pageWidth - margin, footerTop + 10, { align: 'right' })
  }

  return totalPages
}
