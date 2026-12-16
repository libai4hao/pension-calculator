import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import PensionCalculator from '@/components/PensionCalculator.vue'
import zh from '@/locales/zh.json'
import en from '@/locales/en.json'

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

describe('PensionCalculator.vue', () => {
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

    expect(wrapper.find('#version').element.value).toBe('2023')
  })

  test('重置后回到默认输入并清空结果', async () => {
    const wrapper = createWrapper()
    await wrapper.find('#averageSalary').setValue(12000)
    await wrapper.find('form').trigger('submit')
    expect(wrapper.find('.result').exists()).toBe(true)

    await wrapper.findAll('button')[1].trigger('click')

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
    // 基础 8123×30.5×1% = 2477.515；个人 123456/139 ≈ 888.17；过渡 8123×5×1% = 406.15
    expect(wrapper.text()).toContain('3771.84')
  })

  test('计算后修改输入或规则年份会清空旧结果', async () => {
    const wrapper = createWrapper()
    await wrapper.find('form').trigger('submit')
    expect(wrapper.find('.result').exists()).toBe(true)

    await wrapper.find('#averageSalary').setValue(12000)
    expect(wrapper.find('.result').exists()).toBe(false)

    await wrapper.find('form').trigger('submit')
    expect(wrapper.find('.result').exists()).toBe(true)

    wrapper.vm.selectedVersion = '2022'
    await nextTick()
    expect(wrapper.find('.result').exists()).toBe(false)
  })

  test('导出 JSON 使用计算时的输入快照，并在下一轮事件循环释放 Object URL', async () => {
    const wrapper = createWrapper()
    await wrapper.find('form').trigger('submit')

    const originalCreate = URL.createObjectURL
    const originalRevoke = URL.revokeObjectURL
    const createObjectURL = jest.fn(() => 'blob:pension')
    const revokeObjectURL = jest.fn()
    URL.createObjectURL = createObjectURL
    URL.revokeObjectURL = revokeObjectURL
    const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    try {
      const exportButton = wrapper.findAll('button').find((b) => b.text() === '导出 JSON')
      await exportButton.trigger('click')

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
      expect(payload.version).toBe('2023')
      expect(payload.result.total).toBe(3263.31)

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

  test('页面展示中英文估算免责声明', () => {
    expect(createWrapper().text()).toContain('结果仅用于粗略估算')
    expect(createWrapper('en').text()).toContain('Results are for rough estimation only')
  })
})
