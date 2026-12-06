import {
  calculatePension,
  getRegions,
  getVersions,
  getDistributionMonths,
} from '@/composables/usePensionCalculator'

const baseInput = {
  averageSalary: 5000,
  contributionYears: 30,
  personalAccountBalance: 100000,
  retirementAge: 60,
  transitionYears: 10,
  selectedRegion: 'shanghai',
  selectedVersion: '2023',
}

describe('usePensionCalculator', () => {
  test('规则清单来自 rules.json', () => {
    expect(getRegions()).toEqual(['shanghai', 'chongqing'])
    expect(getVersions('shanghai')).toEqual(['2023'])
  })

  test('上海 2023：三段式明细与合计一致', () => {
    const result = calculatePension(baseInput)

    // 基础 = (5000 + 5000) / 2 × 30 × 1% = 1500
    expect(result.basePension).toBeCloseTo(1500, 2)
    // 个人账户 = 100000 / 139
    expect(result.personalPension).toBeCloseTo(719.42, 2)
    // 过渡性 = 5000 × 10 × 1% = 500
    expect(result.transitionPension).toBeCloseTo(500, 2)
    expect(result.total).toBeCloseTo(2719.42, 2)
    expect(result.months).toBe(139)
    expect(result.indexedSalary).toBe(5000)
  })

  test('重庆 2023：不同年限与余额', () => {
    const result = calculatePension({
      ...baseInput,
      averageSalary: 4000,
      contributionYears: 25,
      personalAccountBalance: 80000,
      transitionYears: 5,
      selectedRegion: 'chongqing',
    })

    expect(result.basePension).toBeCloseTo(1000, 2)
    expect(result.personalPension).toBeCloseTo(575.54, 2)
    expect(result.transitionPension).toBeCloseTo(200, 2)
    expect(result.total).toBeCloseTo(1775.54, 2)
  })

  test('指数化工资高于平均工资时抬高基础与过渡部分', () => {
    const result = calculatePension({
      ...baseInput,
      averageSalary: 8000,
      indexedSalary: 12000,
      contributionYears: 20,
      transitionYears: 0,
      personalAccountBalance: 0,
    })

    // (8000 + 12000) / 2 × 20 × 1% = 2000
    expect(result.basePension).toBeCloseTo(2000, 2)
    expect(result.indexedSalary).toBe(12000)
    expect(result.total).toBeCloseTo(2000, 2)
  })

  test('55 岁使用 170 的计发月数', () => {
    expect(getDistributionMonths('shanghai', '2023', 55)).toBe(170)
    const result = calculatePension({
      ...baseInput,
      retirementAge: 55,
      personalAccountBalance: 170000,
      contributionYears: 0,
      transitionYears: 0,
    })
    expect(result.personalPension).toBeCloseTo(1000, 2)
  })

  test('规则里没有的年龄用国标表兜底', () => {
    expect(getDistributionMonths('shanghai', '2023', 63)).toBe(117)
  })

  test('越界的退休年龄抛出可读错误', () => {
    expect(() => calculatePension({ ...baseInput, retirementAge: 35 })).toThrow(/计发月数/)
  })

  test('未配置的地区或年份抛出错误', () => {
    expect(() => calculatePension({ ...baseInput, selectedRegion: 'beijing' })).toThrow(/计算规则/)
    expect(() => calculatePension({ ...baseInput, selectedVersion: '2022' })).toThrow(/计算规则/)
  })

  test('非法输入被拦截', () => {
    expect(() => calculatePension({ ...baseInput, averageSalary: 0 })).toThrow(/平均工资/)
    expect(() => calculatePension({ ...baseInput, contributionYears: -1 })).toThrow(/缴费年限/)
    expect(() => calculatePension({ ...baseInput, personalAccountBalance: -1 })).toThrow(
      /个人账户余额/
    )
  })
})
