import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import PensionCalculator from '@/components/PensionCalculator.vue'
import zh from '@/locales/zh.json'

const createWrapper = () => {
  const i18n = createI18n({
    legacy: false,
    locale: 'zh',
    fallbackLocale: 'zh',
    messages: { zh },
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

    expect(wrapper.text()).toContain('请输入大于 0 的平均工资')
    expect(wrapper.find('.result').exists()).toBe(false)
  })

  test('切换地区后年份选项同步刷新', async () => {
    const wrapper = createWrapper()
    await wrapper.find('#region').setValue('chongqing')

    expect(wrapper.find('#version').element.value).toBe('2023')
  })
})
