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
})
