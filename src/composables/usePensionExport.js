import { nextTick, ref } from 'vue'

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
    } catch (error) {
      exportedAt.value = ''
      exportError.value = messageOf('exportFailed')
    }
  }

  /** PNG / PDF 共用：截图当前卡片，导出按钮与方案区不参与截图 */
  const capture = async () => {
    if (!rootRef.value) throw new Error('root element missing')
    // 按需加载，避免首屏把 html2canvas 打进来；chunk 名固定，便于在 dist 里辨认
    const { default: html2canvas } = await import(
      /* webpackChunkName: "export-image" */ 'html2canvas'
    )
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
    } catch (error) {
      exportedAt.value = ''
      exportError.value = messageOf('exportFailed')
    } finally {
      exporting.value = ''
    }
  }

  const exportPdf = async () => {
    if (!result.value || !lastCalculation.value || isStale.value || exporting.value) return
    exporting.value = 'pdf'
    exportError.value = ''
    exportedAt.value = formatTimestamp()
    try {
      await nextTick()
      const canvas = await capture()
      const { jsPDF } = await import(/* webpackChunkName: "export-pdf" */ 'jspdf')
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' })
      const pageWidth = pdf.internal.pageSize.getWidth()
      const pageHeight = pdf.internal.pageSize.getHeight()
      const margin = 40
      const contentWidth = pageWidth - margin * 2
      const contentHeight = pageHeight - margin * 2
      const scale = contentWidth / canvas.width

      if (canvas.height <= Math.floor(contentHeight / scale)) {
        const ratio = Math.min(scale, contentHeight / canvas.height)
        pdf.addImage(
          canvas.toDataURL('image/png'),
          'PNG',
          margin,
          margin,
          canvas.width * ratio,
          canvas.height * ratio
        )
      } else {
        // 内容超过一页时按 A4 可用高度切片分页，避免整张图被压到字号过小
        const sliceHeight = Math.floor(contentHeight / scale)
        if (!Number.isFinite(sliceHeight) || sliceHeight < 1) {
          throw new Error('invalid canvas size')
        }
        let offset = 0
        let pageIndex = 0
        while (offset < canvas.height) {
          if (pageIndex > 0) pdf.addPage()
          const height = Math.min(sliceHeight, canvas.height - offset)
          const slice = document.createElement('canvas')
          slice.width = canvas.width
          slice.height = height
          const context = slice.getContext('2d')
          if (!context) throw new Error('canvas context unavailable')
          context.drawImage(canvas, 0, offset, canvas.width, height, 0, 0, canvas.width, height)
          pdf.addImage(
            slice.toDataURL('image/png'),
            'PNG',
            margin,
            margin,
            contentWidth,
            height * scale
          )
          offset += height
          pageIndex += 1
        }
      }
      pdf.save('pension-result.pdf')
    } catch (error) {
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
