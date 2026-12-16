import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import html2canvas from 'html2canvas'
import { jsPDF } from 'jspdf'
import PensionCalculator from '@/components/PensionCalculator.vue'
import zh from '@/locales/zh.json'
import en from '@/locales/en.json'

vi.mock('html2canvas', () => ({ __esModule: true, default: vi.fn() }))
vi.mock('jspdf', () => ({ jsPDF: vi.fn() }))

const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 0))

const createWrapper = (locale = 'zh') => {
  const i18n = createI18n({
    legacy: false,
    locale,
    fallbackLocale: 'zh',
    messages: { zh, en },
  })

  return mount(PensionCalculator, {
    global: { plugins: [i18n] },
  })
}

const findButton = (wrapper, text) =>
  wrapper.findAll('button').find((button) => button.text() === text)

const createPdfMock = ({ charWidth = 5 } = {}) => {
  let pageCount = 1
  const pdf = {
    internal: {
      pageSize: {
        getWidth: () => 595,
        getHeight: () => 842,
      },
    },
    addFileToVFS: vi.fn(),
    addFont: vi.fn(),
    setFont: vi.fn(),
    setFontSize: vi.fn(),
    setTextColor: vi.fn(),
    setFillColor: vi.fn(),
    setDrawColor: vi.fn(),
    setLineWidth: vi.fn(),
    rect: vi.fn(),
    line: vi.fn(),
    text: vi.fn(),
    addPage: vi.fn(() => {
      pageCount += 1
    }),
    setPage: vi.fn(),
    getNumberOfPages: vi.fn(() => pageCount),
    getTextWidth: vi.fn((value) => String(value).length * charWidth),
    save: vi.fn(),
  }
  return pdf
}

const mockPdfFontFetch = () =>
  vi.fn(async () => ({ ok: true, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer }))

describe('PensionCalculator.vue', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  test('默认输入计算后展示三段式结果', async () => {
    const wrapper = createWrapper()

    await wrapper.find('form').trigger('submit')

    const text = wrapper.text()
    // 8000 × 30 × 1% = 2400，120000 / 139 ≈ 863.31
    expect(text).toContain('3263.31')
    expect(text).toContain('基础养老金')
    expect(text).toContain('个人账户养老金')
    expect(text).toContain('139')
  })

  test('字段校验错误通过 aria-invalid 与 aria-describedby 关联提示文案', async () => {
    const wrapper = createWrapper()
    await wrapper.find('#averageSalary').setValue(0)
    await wrapper.find('#transitionYears').setValue(999)
    await wrapper.find('form').trigger('submit')

    const salary = wrapper.find('#averageSalary')
    expect(salary.attributes('aria-invalid')).toBe('true')
    expect(salary.attributes('aria-describedby')).toBe('averageSalaryError')
    expect(wrapper.find('#averageSalaryError').exists()).toBe(true)

    const transition = wrapper.find('#transitionYears')
    expect(transition.attributes('aria-invalid')).toBe('true')
    expect(transition.attributes('aria-describedby')).toBe('transitionYearsError')
    expect(wrapper.find('#transitionYearsError').exists()).toBe(true)
  })

  test('平均工资为 0 时给出校验错误，不出结果', async () => {
    const wrapper = createWrapper()
    await wrapper.find('#averageSalary').setValue(0)
    await wrapper.find('form').trigger('submit')

    expect(wrapper.text()).toContain('请输入 0 ~ 10 亿之间的平均工资')
    expect(wrapper.find('.result').exists()).toBe(false)
  })

  test('英文环境下校验错误也走英文文案', async () => {
    const wrapper = createWrapper('en')
    await wrapper.find('#averageSalary').setValue(0)
    await wrapper.find('form').trigger('submit')

    expect(wrapper.text()).toContain('Please enter an average wage between 0 and 1,000,000,000.')
    expect(wrapper.text()).not.toContain('请输入 0 ~ 10 亿之间的平均工资')
  })

  test('切换地区后年份选项同步刷新', async () => {
    const wrapper = createWrapper()
    await wrapper.find('#region').setValue('chongqing')

    expect(wrapper.find('#version').element.value).toBe('2026')
  })

  test('重置后回到默认输入并清空结果', async () => {
    const wrapper = createWrapper()
    await wrapper.find('#averageSalary').setValue(12000)
    await wrapper.find('form').trigger('submit')
    expect(wrapper.find('.result').exists()).toBe(true)

    await findButton(wrapper, '重置').trigger('click')

    expect(wrapper.find('#averageSalary').element.value).toBe('8000')
    expect(wrapper.find('.result').exists()).toBe(false)
  })

  test('导出按钮不参与截图', async () => {
    const wrapper = createWrapper()
    await wrapper.find('form').trigger('submit')

    const actions = wrapper.findAll('.result .actions')
    expect(actions).toHaveLength(1)
    expect(actions[0].attributes('data-html2canvas-ignore')).toBe('true')
  })

  test('表单禁用原生校验并使用任意步进，非整百金额与小数年限也能计算', async () => {
    const wrapper = createWrapper()

    expect(wrapper.find('form').attributes()).toHaveProperty('novalidate')
    expect(wrapper.find('#averageSalary').attributes('step')).toBe('any')
    expect(wrapper.find('#indexedSalary').attributes('step')).toBe('any')
    expect(wrapper.find('#contributionYears').attributes('step')).toBe('any')
    expect(wrapper.find('#personalAccountBalance').attributes('step')).toBe('any')
    expect(wrapper.find('#transitionYears').attributes('step')).toBe('any')

    await wrapper.find('#averageSalary').setValue('8123')
    await wrapper.find('#personalAccountBalance').setValue('123456')
    await wrapper.find('#contributionYears').setValue('30.5')
    await wrapper.find('#transitionYears').setValue('5')
    await wrapper.find('form').trigger('submit')

    expect(wrapper.find('.result').exists()).toBe(true)
    // 基础 8123×30.5×1% = 2477.52；个人 123456/139 ≈ 888.17；上海过渡 8123×5×1.2% = 487.38
    expect(wrapper.text()).toContain('3853.07')
    expect(wrapper.text()).toContain(
      '过渡性养老金（不含虚账实记）= 8123.00 × 5 年 × 1.2% × 100% = 487.38 元'
    )
  })

  test('上海显示虚账实记选填字段并计入结果，校验非法值，切换重庆后隐藏且清空', async () => {
    const wrapper = createWrapper()
    expect(wrapper.find('#virtualAccountAmount').exists()).toBe(true)

    await wrapper.find('#virtualAccountAmount').setValue('12000')
    await wrapper.find('form').trigger('submit')
    expect(wrapper.text()).toContain('3363.31')
    expect(wrapper.find('.breakdown').text()).toContain('虚账实记养老金')
    expect(wrapper.text()).toContain('虚账实记养老金 = 12000.00 ÷ 120 = 100.00 元')

    await wrapper.find('#virtualAccountAmount').setValue('-1')
    await wrapper.find('form').trigger('submit')
    expect(wrapper.text()).toContain('虚账实记金额需在 0 ~ 10 亿之间')
    expect(wrapper.find('.result').exists()).toBe(false)

    await wrapper.find('#virtualAccountAmount').setValue('12000')
    await wrapper.find('#region').setValue('chongqing')
    expect(wrapper.find('#virtualAccountAmount').exists()).toBe(false)
    await wrapper.find('form').trigger('submit')
    expect(wrapper.find('.breakdown').text()).not.toContain('虚账实记养老金')
    expect(wrapper.find('#virtualAccountAmount').exists()).toBe(false)
  })

  test('字段解释、缴费档次辅助填写与规则过时提示可见', async () => {
    const wrapper = createWrapper()
    await wrapper.find('#version').setValue('2023')

    expect(wrapper.findAll('.field-hint').length).toBeGreaterThanOrEqual(6)
    expect(wrapper.text()).toContain('不知道指数化工资？按缴费档次快速填入')
    expect(wrapper.text()).toContain('当前内置 2023 年简化规则')
    expect(wrapper.text()).toContain('隐私提示')

    await wrapper.find('#indexedRatio').setValue('1.5')
    expect(wrapper.find('#indexedSalary').element.value).toBe('12000')
    expect(wrapper.find('#indexedRatio').element.value).toBe('1.5')

    await wrapper.find('#averageSalary').setValue(9000)
    await nextTick()
    expect(wrapper.find('#indexedRatio').element.value).toBe('')
    await wrapper.find('#averageSalary').setValue(8000)

    await wrapper.find('form').trigger('submit')
    // 基础 (8000+12000)/2×30×1% = 3000；个人 863.31
    expect(wrapper.text()).toContain('3863.31')
  })

  test('平均工资为 0 时选择缴费档次不填入，并回到占位项', async () => {
    const wrapper = createWrapper()
    await wrapper.find('#averageSalary').setValue(0)
    await wrapper.find('#indexedRatio').setValue('1.5')

    expect(wrapper.find('#indexedSalary').element.value).toBe('')
    expect(wrapper.find('#indexedRatio').element.value).toBe('')
    expect(wrapper.text()).toContain('请输入 0 ~ 10 亿之间的平均工资')
  })

  test('结果展示计算过程、粗估区间与计算依据假设', async () => {
    const wrapper = createWrapper()
    await wrapper.find('#version').setValue('2023')
    await wrapper.find('form').trigger('submit')

    const text = wrapper.text()
    expect(text).toContain('计算过程')
    expect(text).toContain('基础养老金 = (8000.00 + 8000.00) ÷ 2 × 30 年 × 1% = 2400.00 元')
    expect(text).toContain('个人账户养老金 = 120000.00 ÷ 139 个月 = 863.31 元')
    expect(text).toContain('粗估参考区间')
    expect(text).toContain('3096.98')
    expect(text).toContain('3429.64')
    expect(text).toContain('规则更新时间：2023-12')
    expect(text).toContain('规则来源：项目内置规则')
    expect(text).toContain('该规则年份可能已过时')
    expect(wrapper.find('.breakdown').text()).toContain('退休年龄')
    expect(wrapper.find('.breakdown').text()).toContain('60 岁')
  })

  test('英文环境按地区展示对应的过渡性养老金公式', async () => {
    const wrapper = createWrapper('en')
    await wrapper.find('#transitionYears').setValue('5')
    await wrapper.find('form').trigger('submit')
    expect(wrapper.text()).toContain(
      'Transitional pension (excluding virtual-account portion) = 8000.00 × 5 yrs × 1.2% × 100% = 480.00 CNY'
    )

    await wrapper.find('#region').setValue('chongqing')
    await wrapper.find('#transitionYears').setValue('5')
    await wrapper.find('form').trigger('submit')
    expect(wrapper.text()).toContain(
      'Transitional pension = (8000.00 + 8000.00) / 2 × 5 yrs × 1.4% × 100% = 560.00 CNY'
    )
  })

  test('计算后修改输入或规则年份会标记结果过期、禁用导出，重新计算后恢复', async () => {
    const wrapper = createWrapper()
    await wrapper.find('form').trigger('submit')
    expect(wrapper.find('.result').exists()).toBe(true)
    const exportButton = () => findButton(wrapper, '导出 JSON')
    expect(exportButton().attributes('disabled')).toBeUndefined()

    await wrapper.find('#averageSalary').setValue(12000)
    expect(wrapper.find('.result').exists()).toBe(true)
    expect(wrapper.find('.stale-banner').exists()).toBe(true)
    expect(exportButton().attributes('disabled')).toBeDefined()

    await wrapper.find('form').trigger('submit')
    expect(wrapper.find('.stale-banner').exists()).toBe(false)
    expect(exportButton().attributes('disabled')).toBeUndefined()
    expect(wrapper.text()).toContain('4463.31')

    wrapper.vm.selectedVersion = '2022'
    await nextTick()
    expect(wrapper.find('.stale-banner').exists()).toBe(true)
    expect(exportButton().attributes('disabled')).toBeDefined()
  })

  test('过期后改回原值恢复可导出，过期时直接调用导出被拦截', async () => {
    const wrapper = createWrapper()
    await wrapper.find('form').trigger('submit')
    const originalCreate = URL.createObjectURL
    const createObjectURL = vi.fn(() => 'blob:pension')
    URL.createObjectURL = createObjectURL

    try {
      await wrapper.find('#averageSalary').setValue(12000)
      expect(wrapper.find('.stale-banner').exists()).toBe(true)
      wrapper.vm.exportJson()
      expect(createObjectURL).not.toHaveBeenCalled()
      expect(wrapper.find('.export-meta').exists()).toBe(false)

      await wrapper.find('#averageSalary').setValue(8000)
      await nextTick()
      expect(wrapper.find('.stale-banner').exists()).toBe(false)
      expect(findButton(wrapper, '导出 JSON').attributes('disabled')).toBeUndefined()
    } finally {
      if (originalCreate) URL.createObjectURL = originalCreate
      else delete URL.createObjectURL
    }
  })

  test('导出 JSON 使用计算时的输入快照，并在下一轮事件循环释放 Object URL', async () => {
    const wrapper = createWrapper()
    await wrapper.find('form').trigger('submit')

    const originalCreate = URL.createObjectURL
    const originalRevoke = URL.revokeObjectURL
    const createObjectURL = vi.fn(() => 'blob:pension')
    const revokeObjectURL = vi.fn()
    URL.createObjectURL = createObjectURL
    URL.revokeObjectURL = revokeObjectURL
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    try {
      await findButton(wrapper, '导出 JSON').trigger('click')

      expect(createObjectURL).toHaveBeenCalledTimes(1)
      // 同步释放会取消部分浏览器的下载，必须在下一轮事件循环再 revoke
      expect(revokeObjectURL).not.toHaveBeenCalled()

      const blob = createObjectURL.mock.calls[0][0]
      const text = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result)
        reader.onerror = () => reject(reader.error)
        reader.readAsText(blob)
      })
      const payload = JSON.parse(text)
      expect(payload.averageSalary).toBe(8000)
      expect(payload.version).toBe('2026')
      expect(payload.virtualAccountAmount).toBeNull()
      expect(payload.result.total).toBe(3263.31)
      expect(payload.estimateRange).toEqual({ low: 3096.98, high: 3429.64 })
      expect(payload.ruleMeta).toEqual({ updatedAt: '2026-12', outdated: false })
      expect(typeof payload.exportedAt).toBe('string')
      expect(payload.disclaimer).toContain('仅用于粗略估算')

      await new Promise((resolve) => setTimeout(resolve, 0))
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:pension')
    } finally {
      clickSpy.mockRestore()
      if (originalCreate) URL.createObjectURL = originalCreate
      else delete URL.createObjectURL
      if (originalRevoke) URL.revokeObjectURL = originalRevoke
      else delete URL.revokeObjectURL
    }
  })

  test('保存最多 3 个方案、本地持久化、并排对比、载入与删除', async () => {
    const wrapper = createWrapper()
    const saveButton = () => findButton(wrapper, '保存当前方案')
    await wrapper.find('form').trigger('submit')
    expect(saveButton().attributes('disabled')).toBeUndefined()

    await saveButton().trigger('click')
    const storedAfterFirst = JSON.parse(
      window.localStorage.getItem('pension-calculator.saved-plans.v1')
    )
    expect(storedAfterFirst).toHaveLength(1)
    expect(storedAfterFirst[0].result.total).toBe(3263.31)
    expect(wrapper.text()).toContain('方案 1')

    await wrapper.find('#averageSalary').setValue(12000)
    await wrapper.find('form').trigger('submit')
    await saveButton().trigger('click')

    const tableText = wrapper.find('.compare-table').text()
    expect(tableText).toContain('3263.31')
    expect(tableText).toContain('4463.31')
    expect(tableText).toContain('+1200.00 元')

    await wrapper.find('#averageSalary').setValue(10000)
    await wrapper.find('form').trigger('submit')
    await saveButton().trigger('click')
    expect(
      JSON.parse(window.localStorage.getItem('pension-calculator.saved-plans.v1'))
    ).toHaveLength(3)
    expect(saveButton().attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('最多保存 3 个方案')

    const plan2 = wrapper.findAll('.saved-item').find((item) => item.text().includes('方案 2'))
    await findButton(plan2, '删除').trigger('click')
    // 删除需要二次确认，未确认前方案仍保留
    expect(
      JSON.parse(window.localStorage.getItem('pension-calculator.saved-plans.v1'))
    ).toHaveLength(3)
    await findButton(plan2, '确认删除').trigger('click')
    await nextTick()
    expect(
      JSON.parse(window.localStorage.getItem('pension-calculator.saved-plans.v1'))
    ).toHaveLength(2)

    await wrapper.find('#averageSalary').setValue(5000)
    await wrapper.find('form').trigger('submit')
    const plan1 = wrapper.findAll('.saved-item').find((item) => item.text().includes('方案 1'))
    await findButton(plan1, '载入').trigger('click')
    await nextTick()

    expect(wrapper.find('#averageSalary').element.value).toBe('8000')
    expect(wrapper.text()).toContain('3263.31')
    expect(wrapper.find('.stale-banner').exists()).toBe(false)
  })

  test('导入 JSON 可恢复参数并重新计算，非法文件不改表单并给出错误提示', async () => {
    const wrapper = createWrapper()
    const payload = {
      region: 'chongqing',
      version: '2023',
      averageSalary: 5000,
      indexedSalary: null,
      contributionYears: 25,
      personalAccountBalance: 80000,
      retirementAge: 55,
      transitionYears: 5,
    }
    const file = new File([JSON.stringify(payload)], 'plan.json', { type: 'application/json' })
    const inputTarget = { files: [file], value: 'plan.json' }
    await wrapper.vm.handleImportJson({ target: inputTarget })
    await nextTick()

    expect(wrapper.find('#region').element.value).toBe('chongqing')
    expect(wrapper.find('#averageSalary').element.value).toBe('5000')
    expect(wrapper.find('#contributionYears').element.value).toBe('25')
    expect(wrapper.find('#retirementAge').element.value).toBe('55')
    expect(wrapper.find('#transitionYears').element.value).toBe('5')
    // 重庆 2023：基础 1250 + 个人 470.59 + 过渡 (5000+5000)/2×5×1.4%=350
    expect(wrapper.text()).toContain('2070.59')
    expect(inputTarget.value).toBe('')

    const badCases = [
      { ...payload, averageSalary: null },
      { ...payload, averageSalary: '' },
      { ...payload, averageSalary: 0 },
      { ...payload, retirementAge: 60.5 },
      { ...payload, transitionYears: 'abc' },
      { ...payload, indexedSalary: 'abc' },
      { ...payload, region: 'beijing' },
      { ...payload, version: '2022' },
    ]
    for (const badCase of badCases) {
      const badJsonFile = new File([JSON.stringify(badCase)], 'bad.json', {
        type: 'application/json',
      })
      await wrapper.vm.handleImportJson({
        target: { files: [badJsonFile], value: 'bad.json' },
      })
      await nextTick()
      expect(wrapper.text()).toContain('导入失败')
      // 非法导入不改动当前有效表单和结果
      expect(wrapper.find('#region').element.value).toBe('chongqing')
      expect(wrapper.find('#averageSalary').element.value).toBe('5000')
      expect(wrapper.find('.result').exists()).toBe(true)
    }

    const badFile = new File(['not json'], 'bad.json', { type: 'application/json' })
    await wrapper.vm.handleImportJson({ target: { files: [badFile], value: 'bad.json' } })
    expect(wrapper.text()).toContain('导入失败')

    const hugeFile = new File([JSON.stringify(payload)], 'huge.json', { type: 'application/json' })
    Object.defineProperty(hugeFile, 'size', { value: 256 * 1024 + 1 })
    const hugeTarget = { files: [hugeFile], value: 'huge.json' }
    await wrapper.vm.handleImportJson({ target: hugeTarget })
    await nextTick()
    expect(wrapper.text()).toContain('256 KB')
    expect(hugeTarget.value).toBe('')
    expect(wrapper.find('#averageSalary').element.value).toBe('5000')
  })

  test('导入上海 JSON 可恢复虚账实记字段，非法虚账金额被拒绝且不改当前表单', async () => {
    const wrapper = createWrapper()
    const payload = {
      region: 'shanghai',
      version: '2026',
      averageSalary: 8000,
      indexedSalary: null,
      contributionYears: 30,
      personalAccountBalance: 120000,
      retirementAge: 60,
      transitionYears: 0,
      virtualAccountAmount: 12000,
    }
    const file = new File([JSON.stringify(payload)], 'plan.json', { type: 'application/json' })
    await wrapper.vm.handleImportJson({ target: { files: [file], value: 'plan.json' } })
    await nextTick()

    expect(wrapper.find('#virtualAccountAmount').element.value).toBe('12000')
    expect(wrapper.text()).toContain('3363.31')
    expect(wrapper.text()).toContain('虚账实记养老金 = 12000.00 ÷ 120 = 100.00 元')

    const badFile = new File(
      [JSON.stringify({ ...payload, virtualAccountAmount: -1 })],
      'bad.json',
      { type: 'application/json' }
    )
    await wrapper.vm.handleImportJson({ target: { files: [badFile], value: 'bad.json' } })
    await nextTick()
    expect(wrapper.text()).toContain('导入失败')
    expect(wrapper.find('#virtualAccountAmount').element.value).toBe('12000')
    expect(wrapper.text()).toContain('3363.31')
  })

  test('结果播报容器常驻，计算结果前后都保留 aria-live', async () => {
    const wrapper = createWrapper()
    expect(wrapper.find('[aria-live="polite"]').exists()).toBe(true)
    expect(wrapper.find('.result').exists()).toBe(false)
    await wrapper.find('form').trigger('submit')
    expect(wrapper.find('[aria-live="polite"] .result').exists()).toBe(true)
  })

  test('损坏的本地存储方案被过滤，保留有效方案且不显示 NaN 或 undefined', async () => {
    const first = createWrapper()
    await first.find('form').trigger('submit')
    await findButton(first, '保存当前方案').trigger('click')
    await nextTick()
    const stored = JSON.parse(window.localStorage.getItem('pension-calculator.saved-plans.v1'))
    const brokenPlans = [
      { id: 'bad1', name: '坏方案', input: { region: 'shanghai' }, result: { total: 1 } },
      {
        ...stored[0],
        id: 'bad2',
        name: '缺结果字段',
        result: { total: 1 },
      },
    ]
    window.localStorage.setItem(
      'pension-calculator.saved-plans.v1',
      JSON.stringify([...stored, ...brokenPlans])
    )

    const second = createWrapper()
    expect(second.findAll('.saved-item')).toHaveLength(1)
    expect(second.text()).toContain('方案 1')
    expect(second.text()).not.toContain('NaN')
    expect(second.text()).not.toContain('undefined')
  })

  test('本地存储写入失败时方案仍可在当前页面使用', async () => {
    const wrapper = createWrapper()
    await wrapper.find('form').trigger('submit')
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded')
    })

    try {
      await findButton(wrapper, '保存当前方案').trigger('click')
      await nextTick()
      expect(wrapper.findAll('.saved-item')).toHaveLength(1)
    } finally {
      setItemSpy.mockRestore()
    }
  })

  test('支持手动切换中英文、同步页面语言与标题并记住选择', async () => {
    document.documentElement.lang = 'zh-CN'
    document.title = ''
    const wrapper = createWrapper('zh')
    expect(wrapper.find('h1').text()).toBe('养老金估算与方案对比')
    expect(wrapper.find('.lang-switch').attributes('aria-label')).toBe('语言')
    expect(document.documentElement.lang).toBe('zh-CN')
    expect(document.title).toBe('养老金估算与方案对比')
    expect(wrapper.findAll('.lang-switch button')[0].attributes('aria-pressed')).toBe('true')

    const englishButton = wrapper
      .findAll('.lang-switch button')
      .find((button) => button.text() === 'English')
    await englishButton.trigger('click')

    expect(wrapper.find('h1').text()).toBe('Pension Estimator & Plan Comparison')
    expect(window.localStorage.getItem('pension-calculator.locale.v1')).toBe('en')
    expect(document.documentElement.lang).toBe('en')
    expect(document.title).toBe('Pension Estimator & Plan Comparison')
    expect(englishButton.attributes('aria-pressed')).toBe('true')

    const zhButton = wrapper
      .findAll('.lang-switch button')
      .find((button) => button.text() === '中文')
    await zhButton.trigger('click')
    expect(wrapper.find('h1').text()).toBe('养老金估算与方案对比')
    expect(document.documentElement.lang).toBe('zh-CN')

    window.localStorage.setItem('pension-calculator.locale.v1', 'en')
    const remounted = createWrapper('zh')
    expect(remounted.find('h1').text()).toBe('Pension Estimator & Plan Comparison')
    expect(document.documentElement.lang).toBe('en')
  })

  test('页面展示中英文估算免责声明', () => {
    expect(createWrapper().text()).toContain('结果仅用于粗略估算')
    expect(createWrapper('en').text()).toContain('Results are for rough estimation only')
  })

  test('导出图片会截图并在成功时保留生成时间，失败时回滚且提示错误', async () => {
    const wrapper = createWrapper()
    await wrapper.find('form').trigger('submit')
    html2canvas.mockReset()
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    try {
      html2canvas.mockResolvedValueOnce({
        toDataURL: vi.fn(() => 'data:image/png;base64,abc'),
      })
      await findButton(wrapper, '导出图片').trigger('click')
      await flushPromises()

      expect(html2canvas).toHaveBeenCalledTimes(1)
      expect(html2canvas).toHaveBeenCalledWith(wrapper.vm.rootRef)
      expect(clickSpy).toHaveBeenCalledTimes(1)
      expect(wrapper.find('.export-meta').exists()).toBe(true)
      expect(wrapper.text()).not.toContain('导出失败')

      html2canvas.mockRejectedValueOnce(new Error('boom'))
      await findButton(wrapper, '导出图片').trigger('click')
      await flushPromises()

      expect(wrapper.find('.export-meta').exists()).toBe(false)
      expect(wrapper.text()).toContain('导出失败，请重试')
    } finally {
      clickSpy.mockRestore()
    }
  })

  test('导出 PDF 以文本方式生成、嵌入字体并保留生成时间', async () => {
    const wrapper = createWrapper()
    await wrapper.find('form').trigger('submit')
    html2canvas.mockReset()
    jsPDF.mockReset()
    const pdfInstance = createPdfMock()
    const originalFetch = globalThis.fetch
    const fetchMock = mockPdfFontFetch()
    globalThis.fetch = fetchMock

    try {
      jsPDF.mockImplementationOnce(function () {
        return pdfInstance
      })

      await findButton(wrapper, '导出 PDF').trigger('click')
      await vi.waitFor(() => expect(pdfInstance.save).toHaveBeenCalledWith('pension-result.pdf'))

      expect(html2canvas).not.toHaveBeenCalled()
      expect(fetchMock).toHaveBeenCalled()
      expect(jsPDF).toHaveBeenCalledWith({
        orientation: 'portrait',
        unit: 'pt',
        format: 'a4',
      })
      expect(pdfInstance.addFileToVFS).toHaveBeenCalledWith(
        'NotoSansSC-Subset.ttf',
        expect.any(String)
      )
      expect(pdfInstance.addFont).toHaveBeenCalledWith(
        'NotoSansSC-Subset.ttf',
        'NotoSansSC',
        'normal'
      )
      const drawnText = pdfInstance.text.mock.calls.map(([value]) => value)
      expect(drawnText).toContain('计算结果')
      expect(drawnText).toContain('3263.31 元')
      expect(drawnText).toContain('基础养老金')
      expect(drawnText).toContain('计算过程')
      expect(drawnText).toContain('1 / 1')
      expect(wrapper.find('.export-meta').exists()).toBe(true)
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  test('导出 PDF 内容较长时自动分页并写入页码', async () => {
    const wrapper = createWrapper()
    await wrapper.find('form').trigger('submit')
    jsPDF.mockReset()
    const pdfInstance = createPdfMock({ charWidth: 80 })
    const originalFetch = globalThis.fetch
    globalThis.fetch = mockPdfFontFetch()

    try {
      jsPDF.mockImplementationOnce(function () {
        return pdfInstance
      })

      await findButton(wrapper, '导出 PDF').trigger('click')
      await vi.waitFor(() => expect(pdfInstance.save).toHaveBeenCalledWith('pension-result.pdf'))

      expect(pdfInstance.addPage).toHaveBeenCalled()
      const pageCount = pdfInstance.getNumberOfPages()
      expect(pageCount).toBeGreaterThan(1)
      const pageLabels = pdfInstance.text.mock.calls
        .map(([value]) => value)
        .filter((value) => /^\d+ \/ \d+$/.test(value))
      expect(pageLabels).toContain(`1 / ${pageCount}`)
      expect(pageLabels).toContain(`${pageCount} / ${pageCount}`)
    } finally {
      globalThis.fetch = originalFetch
    }
  })
})
