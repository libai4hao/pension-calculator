import {
  DEFAULT_INPUTS,
  calculatePension,
  estimatePensionRange,
  getDistributionMonths,
  getRegions,
  getRuleMeta,
  getRules,
  getVersions,
  validateInputs,
} from '@/composables/usePensionCalculator'
import rules from '@/data/rules.json'
import ruleMeta from '@/data/ruleMeta.json'
import { isValidRule, isValidRuleMeta } from '@/utils/schema'

const baseInput = {
  averageSalary: 5000,
  contributionYears: 30,
  personalAccountBalance: 100000,
  retirementAge: 60,
  transitionYears: 10,
  selectedRegion: 'shanghai',
  selectedVersion: '2023',
}

/** 取出抛出的错误码，没抛错时返回 undefined */
const codeOf = (fn) => {
  try {
    fn()
    return undefined
  } catch (error) {
    return error.code
  }
}

describe('usePensionCalculator', () => {
  test('规则清单来自 rules.json', () => {
    expect(getRegions()).toEqual(['shanghai', 'chongqing'])
    expect(getVersions('shanghai')).toEqual(['2026', '2025', '2024', '2023'])
    expect(getVersions('chongqing')).toEqual(['2026', '2025', '2024', '2023'])
  })

  test('上海 2023：三段式明细与合计一致', () => {
    const result = calculatePension(baseInput)

    // 基础 = (5000 + 5000) / 2 × 30 × 1% = 1500
    expect(result.basePension).toBeCloseTo(1500, 2)
    // 个人账户 = 100000 / 139
    expect(result.personalPension).toBeCloseTo(719.42, 2)
    // 上海过渡性 = 当地月平均工资 5000 × 视同缴费 10 年 × 1.2% = 600（不含虚账实记部分）
    expect(result.transitionPension).toBeCloseTo(600, 2)
    expect(result.total).toBeCloseTo(2819.42, 2)
    expect(result.months).toBe(139)
    expect(result.indexedSalary).toBe(5000)
    expect(result.virtualAccountPension).toBe(0)
  })

  test('上海虚账实记选填，按规则除数 120 计入过渡性养老金；重庆忽略', () => {
    const withoutVirtual = calculatePension({ ...baseInput, virtualAccountAmount: '' })
    const withVirtual = calculatePension({ ...baseInput, virtualAccountAmount: 12000 })

    expect(withoutVirtual.virtualAccountPension).toBe(0)
    expect(withVirtual.virtualAccountPension).toBeCloseTo(100, 2)
    expect(withVirtual.transitionPension).toBeCloseTo(600, 2)
    expect(withVirtual.total - withoutVirtual.total).toBeCloseTo(100, 2)
    expect(withVirtual.factors.virtualAccountDivisor).toBe(120)

    const chongqing = calculatePension({
      ...baseInput,
      selectedRegion: 'chongqing',
      virtualAccountAmount: 12000,
    })
    expect(chongqing.virtualAccountPension).toBe(0)
  })

  test('重庆 2023：过渡性养老金按平均工资与指数化工资的平均值 × 1.4%', () => {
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
    // (4000 + 4000) / 2 × 5 × 1.4% = 280
    expect(result.transitionPension).toBeCloseTo(280, 2)
    expect(result.total).toBeCloseTo(1855.54, 2)
  })

  test('2024–2026 规则沿用现行地区口径，最新版本为 2026', () => {
    const shanghai = calculatePension({
      ...baseInput,
      selectedVersion: '2026',
    })
    expect(shanghai.transitionPension).toBeCloseTo(600, 2)

    const chongqing = calculatePension({
      ...baseInput,
      averageSalary: 8000,
      indexedSalary: 12000,
      contributionYears: 30,
      personalAccountBalance: 0,
      transitionYears: 10,
      selectedRegion: 'chongqing',
      selectedVersion: '2026',
    })
    // 基础 (8000 + 12000) / 2 × 30 × 1% = 3000；过渡 (8000 + 12000) / 2 × 10 × 1.4% = 1400
    expect(chongqing.basePension).toBeCloseTo(3000, 2)
    expect(chongqing.transitionPension).toBeCloseTo(1400, 2)
    expect(chongqing.total).toBeCloseTo(4400, 2)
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

  test('结果携带用于解释公式的规则系数', () => {
    const result = calculatePension(baseInput)

    expect(result.factors).toEqual({
      basePensionFactor: 0.01,
      transitionPensionFactor: 0.012,
      transitionCoverage: 1,
      virtualAccountDivisor: 120,
      transitionBase: 'average',
    })
  })

  test('粗估参考区间按缴费年限 ±1 年、个人账户余额 ±10% 测算', () => {
    const result = calculatePension(baseInput)
    const range = estimatePensionRange(baseInput)

    expect(range.low).toBeCloseTo(2697.48, 2)
    expect(range.high).toBeCloseTo(2941.37, 2)
    expect(range.low).toBeLessThan(result.total)
    expect(range.high).toBeGreaterThan(result.total)
  })

  test('粗估参考区间边界：0 年/0 余额、上限年限与余额上限均可计算', () => {
    const zero = estimatePensionRange({
      ...baseInput,
      contributionYears: 0,
      transitionYears: 0,
      personalAccountBalance: 0,
    })
    expect(zero.low).toBe(0)
    expect(zero.high).toBeGreaterThan(0)

    const cappedYears = estimatePensionRange({
      ...baseInput,
      contributionYears: 80,
      transitionYears: 80,
    })
    expect(Number.isFinite(cappedYears.low)).toBe(true)
    expect(Number.isFinite(cappedYears.high)).toBe(true)
    expect(cappedYears.low).toBeLessThanOrEqual(cappedYears.high)

    const maxBalanceInput = { ...baseInput, personalAccountBalance: 1e12 }
    const cappedBalance = estimatePensionRange(maxBalanceInput)
    const maxBalanceTotal = calculatePension(maxBalanceInput).total
    expect(Number.isFinite(cappedBalance.low)).toBe(true)
    expect(Number.isFinite(cappedBalance.high)).toBe(true)
    expect(cappedBalance.low).toBeLessThan(maxBalanceTotal)
    expect(cappedBalance.high).toBeGreaterThan(maxBalanceTotal)
  })

  test('规则元信息标记历史年份过时，2026 为当前规则，缺失时保守标记过时', () => {
    expect(getRuleMeta('shanghai', '2023')).toEqual({ updatedAt: '2023-12', outdated: true })
    expect(getRuleMeta('chongqing', '2024')).toEqual({ updatedAt: '2024-12', outdated: true })
    expect(getRuleMeta('shanghai', '2025')).toEqual({ updatedAt: '2025-12', outdated: true })
    expect(getRuleMeta('shanghai', '2026')).toEqual({ updatedAt: '2026-12', outdated: false })
    expect(getRuleMeta('shanghai', '2099')).toEqual({ updatedAt: '2099', outdated: true })
  })

  test('退休年龄必须是 40~70 的整数', () => {
    expect(validateInputs({ ...baseInput, retirementAge: 60.5 })).toEqual({
      retirementAge: 'retirementAge',
    })
    expect(validateInputs({ ...baseInput, retirementAge: '60' })).toEqual({})
    expect(codeOf(() => calculatePension({ ...baseInput, retirementAge: 60.5 }))).toBe(
      'retirementAge'
    )
    expect(codeOf(() => getDistributionMonths('shanghai', '2023', 60.5))).toBe('distributionMonths')
  })

  describe('校验', () => {
    test('合法输入不返回错误', () => {
      expect(validateInputs(baseInput)).toEqual({})
    })

    test('默认值本身通过校验', () => {
      expect(validateInputs(DEFAULT_INPUTS)).toEqual({})
    })

    test('逐项返回与字段同名的错误码', () => {
      expect(validateInputs({ ...baseInput, averageSalary: 0 })).toEqual({
        averageSalary: 'averageSalary',
      })
      expect(validateInputs({ ...baseInput, contributionYears: -1 })).toEqual({
        contributionYears: 'contributionYears',
      })
      expect(validateInputs({ ...baseInput, personalAccountBalance: -1 })).toEqual({
        personalAccountBalance: 'personalAccountBalance',
      })
      expect(validateInputs({ ...baseInput, transitionYears: -1 })).toEqual({
        transitionYears: 'transitionYears',
      })
      expect(validateInputs({ ...baseInput, retirementAge: 39 })).toEqual({
        retirementAge: 'retirementAge',
      })
      expect(validateInputs({ ...baseInput, retirementAge: 71 })).toEqual({
        retirementAge: 'retirementAge',
      })
    })

    test('虚账实记金额可留空，填了需在 0 ~ 10 亿之间', () => {
      expect(validateInputs({ ...baseInput, virtualAccountAmount: '' })).toEqual({})
      expect(validateInputs({ ...baseInput, virtualAccountAmount: null })).toEqual({})
      expect(validateInputs({ ...baseInput, virtualAccountAmount: undefined })).toEqual({})
      expect(validateInputs({ ...baseInput, virtualAccountAmount: 0 })).toEqual({})
      expect(validateInputs({ ...baseInput, virtualAccountAmount: 1e9 })).toEqual({})
      expect(validateInputs({ ...baseInput, virtualAccountAmount: -1 })).toEqual({
        virtualAccountAmount: 'virtualAccountAmount',
      })
      expect(validateInputs({ ...baseInput, virtualAccountAmount: 1e9 + 1 })).toEqual({
        virtualAccountAmount: 'virtualAccountAmount',
      })
      expect(validateInputs({ ...baseInput, virtualAccountAmount: 'abc' })).toEqual({
        virtualAccountAmount: 'virtualAccountAmount',
      })
      expect(codeOf(() => calculatePension({ ...baseInput, virtualAccountAmount: -1 }))).toBe(
        'virtualAccountAmount'
      )
    })

    test('指数化工资留空合法，填 0 报错而不是静默回退', () => {
      expect(validateInputs({ ...baseInput, indexedSalary: '' })).toEqual({})
      expect(validateInputs({ ...baseInput, indexedSalary: 0 })).toEqual({
        indexedSalary: 'indexedSalary',
      })
    })

    test('null 与 undefined 按空表单处理，不抛原始 TypeError', () => {
      expect(validateInputs(null)).toEqual({
        averageSalary: 'averageSalary',
        retirementAge: 'retirementAge',
      })
      expect(validateInputs(undefined)).toEqual(validateInputs(null))
      expect(codeOf(() => calculatePension(null))).toBe('averageSalary')
      expect(codeOf(() => calculatePension(undefined))).toBe('averageSalary')
    })

    test('超出上限的输入按字段报错，不参与计算', () => {
      expect(validateInputs({ ...baseInput, contributionYears: 99999 })).toEqual({
        contributionYears: 'contributionYears',
      })
      expect(validateInputs({ ...baseInput, averageSalary: 2e9 })).toEqual({
        averageSalary: 'averageSalary',
      })
      expect(validateInputs({ ...baseInput, indexedSalary: 2e9 })).toEqual({
        indexedSalary: 'indexedSalary',
      })
      expect(validateInputs({ ...baseInput, personalAccountBalance: 2e12 })).toEqual({
        personalAccountBalance: 'personalAccountBalance',
      })
      expect(validateInputs({ ...baseInput, transitionYears: 81 })).toEqual({
        transitionYears: 'transitionYears',
      })
    })

    test('非数字字符串与 Infinity 报错而不是被吞成 0', () => {
      expect(validateInputs({ ...baseInput, averageSalary: 'abc' })).toEqual({
        averageSalary: 'averageSalary',
      })
      expect(validateInputs({ ...baseInput, averageSalary: Infinity })).toEqual({
        averageSalary: 'averageSalary',
      })
      expect(validateInputs({ ...baseInput, contributionYears: 'abc' })).toEqual({
        contributionYears: 'contributionYears',
      })
      expect(validateInputs({ ...baseInput, personalAccountBalance: NaN })).toEqual({
        personalAccountBalance: 'personalAccountBalance',
      })
      // 缴费年限留空按 0 参与，基础用例的过渡年限 10 > 0，触发交叉校验
      expect(validateInputs({ ...baseInput, contributionYears: '' })).toEqual({
        transitionYears: 'transitionYears',
      })
      // 缴费年限与过渡年限都留空则合法
      expect(validateInputs({ ...baseInput, contributionYears: '', transitionYears: '' })).toEqual(
        {}
      )
    })

    test('过渡年限不能大于缴费年限', () => {
      // 基础用例是 30 年缴费 / 10 年过渡，合法
      expect(validateInputs({ ...baseInput, transitionYears: 30 })).toEqual({})
      expect(validateInputs({ ...baseInput, transitionYears: 31 })).toEqual({
        transitionYears: 'transitionYears',
      })
      // 缴费年限留空按 0 参与，任何过渡年限都报错
      expect(validateInputs({ ...baseInput, contributionYears: '', transitionYears: 1 })).toEqual({
        transitionYears: 'transitionYears',
      })
      // 过渡年限留空不触发交叉校验
      expect(validateInputs({ ...baseInput, transitionYears: '' })).toEqual({})
      // 缴费年限非法时报它自己的错误，交叉校验让位于字段校验
      expect(
        validateInputs({ ...baseInput, contributionYears: 'abc', transitionYears: 10 })
      ).toEqual({ contributionYears: 'contributionYears' })
      // 交叉校验同样拦截计算入口
      expect(codeOf(() => calculatePension({ ...baseInput, transitionYears: 50 }))).toBe(
        'transitionYears'
      )
    })
  })

  describe('运行时 schema', () => {
    test('现有规则与元信息全部通过校验', () => {
      for (const region of Object.keys(rules)) {
        for (const version of Object.keys(rules[region])) {
          expect(isValidRule(rules[region][version])).toBe(true)
          expect(isValidRuleMeta(ruleMeta[region][version])).toBe(true)
        }
      }
    })

    test('非法规则与元信息被拒绝', () => {
      expect(isValidRule(null)).toBe(false)
      expect(isValidRule({ basePensionFactor: -0.01 })).toBe(false)
      expect(isValidRule({ transitionCoverage: 1.5 })).toBe(false)
      expect(isValidRule({ transitionBase: 'unknown' })).toBe(false)
      expect(isValidRule({ virtualAccountDivisor: 0 })).toBe(false)
      expect(isValidRule({ virtualAccountDivisor: -120 })).toBe(false)
      expect(isValidRule({ virtualAccountDivisor: 120 })).toBe(true)
      expect(isValidRule({ distributionMonths: { 60: 0 } })).toBe(false)
      expect(isValidRule({ distributionMonths: { 60.5: 139 } })).toBe(false)
      expect(isValidRuleMeta({ updatedAt: '', outdated: false })).toBe(false)
      expect(isValidRuleMeta({ updatedAt: '2026-12', outdated: 'no' })).toBe(false)
    })
  })

  describe('错误码', () => {
    test('计算前先走校验', () => {
      expect(codeOf(() => calculatePension({ ...baseInput, averageSalary: 0 }))).toBe(
        'averageSalary'
      )
      expect(codeOf(() => calculatePension({ ...baseInput, contributionYears: -1 }))).toBe(
        'contributionYears'
      )
      expect(codeOf(() => calculatePension({ ...baseInput, personalAccountBalance: -1 }))).toBe(
        'personalAccountBalance'
      )
      expect(codeOf(() => calculatePension({ ...baseInput, transitionYears: -1 }))).toBe(
        'transitionYears'
      )
      expect(codeOf(() => calculatePension({ ...baseInput, retirementAge: 35 }))).toBe(
        'retirementAge'
      )
      expect(codeOf(() => calculatePension({ ...baseInput, contributionYears: 99999 }))).toBe(
        'contributionYears'
      )
    })

    test('规则系数被配大导致结果溢出时，兜底报错而不是返回 Infinity', async () => {
      vi.resetModules()
      vi.doMock('@/data/rules.json', () => ({
        default: {
          shanghai: {
            2023: {
              basePensionFactor: 1e306,
              transitionPensionFactor: 1e306,
              transitionCoverage: 1,
            },
          },
        },
      }))
      try {
        // 重新加载被测模块，让它读到上面的 mock 规则
        const { calculatePension: calc } = await import('@/composables/usePensionCalculator')
        expect(codeOf(() => calc({ ...baseInput }))).toBe('calculationOverflow')
      } finally {
        vi.doUnmock('@/data/rules.json')
        vi.resetModules()
      }
    })

    test('未配置的地区或年份返回 regionNotFound / versionNotFound', () => {
      expect(codeOf(() => calculatePension({ ...baseInput, selectedRegion: 'beijing' }))).toBe(
        'regionNotFound'
      )
      expect(codeOf(() => calculatePension({ ...baseInput, selectedVersion: '2022' }))).toBe(
        'versionNotFound'
      )
      expect(codeOf(() => getRules('beijing', '2023'))).toBe('regionNotFound')
      expect(codeOf(() => getRules('shanghai', '2022'))).toBe('versionNotFound')
    })

    test('规则配置不完整时兜底返回 invalidRule', async () => {
      vi.resetModules()
      vi.doMock('@/data/rules.json', () => ({
        default: { shanghai: { 2023: { basePensionFactor: -1 } } },
      }))
      try {
        const { calculatePension: calc } = await import('@/composables/usePensionCalculator')
        expect(codeOf(() => calc({ ...baseInput }))).toBe('invalidRule')
      } finally {
        vi.doUnmock('@/data/rules.json')
        vi.resetModules()
      }
    })

    test('错误 message 与 code 一致，便于日志定位', () => {
      try {
        calculatePension({ ...baseInput, averageSalary: 0 })
      } catch (error) {
        expect(error.message).toBe('averageSalary')
      }
    })
  })
})
