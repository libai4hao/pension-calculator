import { nextTick, ref } from 'vue'
import pdfFontUrl from '@/assets/fonts/NotoSansSC-Subset.ttf?url'

/**
 * 养老金结果导出：JSON / PNG / PDF。
 * 只读取 lastCalculation 快照；结果过期（isStale）或正在导出时直接忽略。
 */
export function usePensionExport({
  t,
  locale,
  rootRef,
  result,
  lastCalculation,
  isStale,
  messageOf,
  regionLabel = (region) => region,
  calculationSteps,
}) {
  const exportedAt = ref('')
  const exporting = ref('')
  const exportError = ref('')

  const formatTimestamp = () => {
    const now = new Date()
    const intlLocale = locale.value === 'en' ? 'en-US' : 'zh-CN'
    return `${now.toLocaleDateString(intlLocale)} ${now.toLocaleTimeString(intlLocale)}`
  }

  const exportPayload = () => ({
    ...lastCalculation.value,
    result: {
      ...lastCalculation.value.result,
      factors: { ...(lastCalculation.value.result.factors || {}) },
    },
    estimateRange: lastCalculation.value.estimateRange
      ? { ...lastCalculation.value.estimateRange }
      : null,
    ruleMeta: { ...lastCalculation.value.ruleMeta },
    exportedAt: exportedAt.value,
    disclaimer: t('disclaimer'),
  })

  const download = (url, filename) => {
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const exportJson = () => {
    if (!result.value || !lastCalculation.value || isStale.value || exporting.value) return
    exportError.value = ''
    exportedAt.value = formatTimestamp()
    try {
      const blob = new Blob([JSON.stringify(exportPayload(), null, 2)], {
        type: 'application/json',
      })
      const url = URL.createObjectURL(blob)
      download(url, 'pension-result.json')
      setTimeout(() => URL.revokeObjectURL(url), 0)
    } catch {
      exportedAt.value = ''
      exportError.value = messageOf('exportFailed')
    }
  }

  /** PNG 导出：截图当前卡片，导出按钮与方案区不参与截图 */
  const capture = async () => {
    if (!rootRef.value) throw new Error('root element missing')
    // 按需加载，避免首屏把 html2canvas 打进来
    const { default: html2canvas } = await import('html2canvas')
    return html2canvas(rootRef.value)
  }

  const exportPng = async () => {
    if (!result.value || !lastCalculation.value || isStale.value || exporting.value) return
    exporting.value = 'png'
    exportError.value = ''
    exportedAt.value = formatTimestamp()
    try {
      await nextTick()
      const canvas = await capture()
      download(canvas.toDataURL('image/png'), 'pension-result.png')
    } catch {
      exportedAt.value = ''
      exportError.value = messageOf('exportFailed')
    } finally {
      exporting.value = ''
    }
  }

  const arrayBufferToBase64 = (buffer) => {
    const bytes = new Uint8Array(buffer)
    const chunkSize = 0x8000
    let binary = ''
    for (let index = 0; index < bytes.length; index += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize))
    }
    return btoa(binary)
  }

  const exportPdf = async () => {
    if (!result.value || !lastCalculation.value || isStale.value || exporting.value) return
    exporting.value = 'pdf'
    exportError.value = ''
    exportedAt.value = formatTimestamp()
    try {
      await nextTick()
      const [{ jsPDF }, { renderPensionPdf, PDF_FONT_NAME, PDF_FONT_FILE }] = await Promise.all([
        import('jspdf'),
        import('@/utils/pensionPdf'),
      ])
      const response = await fetch(pdfFontUrl)
      if (!response.ok) throw new Error('pdf font unavailable')
      const fontBase64 = arrayBufferToBase64(await response.arrayBuffer())
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' })
      pdf.addFileToVFS(PDF_FONT_FILE, fontBase64)
      pdf.addFont(PDF_FONT_FILE, PDF_FONT_NAME, 'normal')
      renderPensionPdf(pdf, {
        snapshot: lastCalculation.value,
        t,
        regionLabel,
        calculationSteps: calculationSteps ? calculationSteps.value : [],
        exportedAt: exportedAt.value,
      })
      pdf.save('pension-result.pdf')
    } catch {
      exportedAt.value = ''
      exportError.value = messageOf('exportFailed')
    } finally {
      exporting.value = ''
    }
  }

  return {
    exportedAt,
    exporting,
    exportError,
    exportJson,
    exportPng,
    exportPdf,
  }
}
