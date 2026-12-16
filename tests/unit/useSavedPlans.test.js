import { nextTick, ref } from 'vue'
import { useSavedPlans, SAVED_PLANS_STORAGE_KEY } from '@/composables/useSavedPlans'

const t = (key) => key
const regionLabel = (region) => region
const formatAmount = (value) => Number(value).toFixed(2)

const makeSnapshot = () => ({
  region: 'shanghai',
  version: '2026',
  averageSalary: 8000,
  indexedSalary: 5000,
  contributionYears: 30,
  personalAccountBalance: 100000,
  retirementAge: 60,
  transitionYears: 0,
  result: {
    total: 2669.42,
    basePension: 1950,
    personalPension: 719.42,
    transitionPension: 0,
    months: 139,
    indexedSalary: 5000,
    factors: {
      basePensionFactor: 0.01,
      transitionPensionFactor: 0.012,
      transitionCoverage: 1,
      transitionBase: 'average',
    },
  },
  estimateRange: { low: 2500, high: 2850 },
  ruleMeta: { updatedAt: '2026-12', outdated: false },
})

const createPlans = (overrides = {}) => {
  const result = ref('result' in overrides ? overrides.result : { total: 2669.42 })
  const lastCalculation = ref(
    'lastCalculation' in overrides ? overrides.lastCalculation : makeSnapshot()
  )
  const isStale = ref(Boolean(overrides.isStale))
  return {
    result,
    lastCalculation,
    isStale,
    ...useSavedPlans({ t, regionLabel, formatAmount, result, lastCalculation, isStale }),
  }
}

describe('useSavedPlans', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  test('过滤损坏的本地存储方案', () => {
    window.localStorage.setItem(SAVED_PLANS_STORAGE_KEY, JSON.stringify([{ bad: true }, 'oops']))
    const plans = createPlans()
    expect(plans.savedPlans.value).toEqual([])
  })

  test('保存方案写入本地存储并可重新读取', async () => {
    const plans = createPlans()
    expect(plans.canSavePlan.value).toBe(true)
    plans.savePlan()
    await nextTick()

    expect(plans.savedPlans.value).toHaveLength(1)
    expect(plans.savedPlans.value[0].result.total).toBe(2669.42)
    expect(JSON.parse(window.localStorage.getItem(SAVED_PLANS_STORAGE_KEY))).toHaveLength(1)

    const reloaded = createPlans()
    expect(reloaded.savedPlans.value).toHaveLength(1)
    expect(reloaded.savedPlans.value[0].input.region).toBe('shanghai')
  })

  test('带虚账实记的方案可保存并重算通过，篡改虚账结果会被过滤', async () => {
    const snapshot = makeSnapshot()
    snapshot.virtualAccountAmount = 12000
    snapshot.result.virtualAccountPension = 100
    snapshot.result.total = 2769.42
    snapshot.result.factors.virtualAccountDivisor = 120
    const plans = createPlans({ lastCalculation: snapshot })
    plans.savePlan()
    await nextTick()

    const stored = JSON.parse(window.localStorage.getItem(SAVED_PLANS_STORAGE_KEY))
    expect(stored[0].input.virtualAccountAmount).toBe(12000)
    expect(stored[0].result.virtualAccountPension).toBe(100)
    expect(createPlans().savedPlans.value).toHaveLength(1)

    stored[0].result.virtualAccountPension = 500
    window.localStorage.setItem(SAVED_PLANS_STORAGE_KEY, JSON.stringify(stored))
    expect(createPlans().savedPlans.value).toEqual([])
  })

  test('过滤结果与输入不一致的本地存储方案', async () => {
    const plans = createPlans()
    plans.savePlan()
    await nextTick()
    const stored = JSON.parse(window.localStorage.getItem(SAVED_PLANS_STORAGE_KEY))
    stored[0].result.total += 1
    stored[0].result.factors.basePensionFactor = 0.02
    window.localStorage.setItem(SAVED_PLANS_STORAGE_KEY, JSON.stringify(stored))

    expect(createPlans().savedPlans.value).toEqual([])
  })

  test('方案对比包含虚账实记金额行，空白金额显示破折号', async () => {
    const plans = createPlans()
    plans.savePlan()
    await nextTick()

    const snapshot = makeSnapshot()
    snapshot.virtualAccountAmount = 12000
    snapshot.result.virtualAccountPension = 100
    snapshot.result.total = 2769.42
    snapshot.result.factors.virtualAccountDivisor = 120
    plans.lastCalculation.value = snapshot
    plans.savePlan()
    await nextTick()

    expect(plans.savedPlans.value).toHaveLength(2)
    const row = plans.compareRows.value.find((item) => item.key === 'virtualAccountAmount')
    expect(row).toEqual({
      key: 'virtualAccountAmount',
      label: 'compareVirtualAccountAmount',
      values: ['—', '12000.00'],
    })
  })

  test('结果过期时不可保存，缺少结果时不可保存', () => {
    expect(createPlans({ isStale: true }).canSavePlan.value).toBe(false)
    expect(createPlans({ result: null }).canSavePlan.value).toBe(false)
  })

  test('删除需要确认状态，确认后移除方案', async () => {
    const plans = createPlans()
    plans.savePlan()
    await nextTick()
    const id = plans.savedPlans.value[0].id

    plans.requestDeletePlan(id)
    expect(plans.confirmingDeleteId.value).toBe(id)
    plans.cancelDeletePlan()
    expect(plans.confirmingDeleteId.value).toBe('')

    plans.requestDeletePlan(id)
    plans.deletePlan(id)
    await nextTick()
    expect(plans.savedPlans.value).toEqual([])
    expect(plans.confirmingDeleteId.value).toBe('')
  })
})
