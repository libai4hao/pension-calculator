import { computed, ref, watch } from 'vue'
import {
  calculatePension,
  getRegions,
  getVersions,
  validateInputs,
} from '@/composables/usePensionCalculator'
import { isFiniteNumber, isValidRuleMeta, TRANSITION_BASES } from '@/utils/schema'
import { readStorage, writeStorage } from '@/utils/storage'

export const SAVED_PLANS_STORAGE_KEY = 'pension-calculator.saved-plans.v1'
export const SAVED_PLAN_LIMIT = 3

const RESULT_NUMBER_KEYS = [
  'total',
  'basePension',
  'personalPension',
  'transitionPension',
  'virtualAccountPension',
  'months',
  'indexedSalary',
]
const FACTOR_NUMBER_KEYS = [
  'basePensionFactor',
  'transitionPensionFactor',
  'transitionCoverage',
  'virtualAccountDivisor',
]
const normalizeResultNumber = (result, key) =>
  key === 'virtualAccountPension' && result[key] === undefined ? 0 : result[key]
const normalizeFactorNumber = (factors, key) =>
  key === 'virtualAccountDivisor' && factors[key] === undefined ? 120 : factors[key]
const RESULT_TOLERANCE = 0.005
const FACTOR_TOLERANCE = 1e-9

/** 用当前规则重算，确认本地存储的结果与输入一致，避免展示被篡改或过期的数值 */
const matchesStoredResult = (plan) => {
  let recalculated
  try {
    recalculated = calculatePension({
      ...plan.input,
      selectedRegion: plan.input.region,
      selectedVersion: String(plan.input.version),
    })
  } catch {
    return false
  }
  const { result } = plan
  if (
    RESULT_NUMBER_KEYS.some(
      (key) => Math.abs(normalizeResultNumber(result, key) - recalculated[key]) >= RESULT_TOLERANCE
    )
  ) {
    return false
  }
  if (
    FACTOR_NUMBER_KEYS.some(
      (key) =>
        Math.abs(normalizeFactorNumber(result.factors, key) - recalculated.factors[key]) >=
        FACTOR_TOLERANCE
    )
  ) {
    return false
  }
  return result.factors.transitionBase === recalculated.factors.transitionBase
}

const isValidStoredPlan = (plan) => {
  if (!plan || typeof plan !== 'object') return false
  if (typeof plan.id !== 'string' || !plan.id) return false
  if (typeof plan.name !== 'string' || !plan.name) return false
  if (typeof plan.savedAt !== 'string' || !plan.savedAt) return false
  if (!plan.input || typeof plan.input !== 'object') return false

  const input = plan.input
  if (typeof input.region !== 'string' || !getRegions().includes(input.region)) return false
  if (typeof input.version !== 'string' && typeof input.version !== 'number') return false
  const version = String(input.version)
  if (!getVersions(input.region).includes(version)) return false
  const numericInputKeys = [
    'averageSalary',
    'contributionYears',
    'personalAccountBalance',
    'retirementAge',
    'transitionYears',
  ]
  if (numericInputKeys.some((key) => !isFiniteNumber(input[key]))) return false
  if (!(input.indexedSalary === null || isFiniteNumber(input.indexedSalary))) return false
  if (!(
    input.virtualAccountAmount === undefined ||
    input.virtualAccountAmount === null ||
    isFiniteNumber(input.virtualAccountAmount)
  )) {
    return false
  }
  if (
    Object.keys(
      validateInputs({
        ...input,
        virtualAccountAmount: input.virtualAccountAmount ?? null,
      })
    ).length > 0
  ) {
    return false
  }

  const result = plan.result
  if (!result || typeof result !== 'object') return false
  if (RESULT_NUMBER_KEYS.some((key) => !isFiniteNumber(normalizeResultNumber(result, key)))) {
    return false
  }
  const factors = result.factors
  if (!factors || typeof factors !== 'object') return false
  if (FACTOR_NUMBER_KEYS.some((key) => !isFiniteNumber(normalizeFactorNumber(factors, key)))) {
    return false
  }
  if (!TRANSITION_BASES.includes(factors.transitionBase)) return false

  const range = plan.estimateRange
  if (
    range !== null &&
    (!range ||
      typeof range !== 'object' ||
      !isFiniteNumber(range.low) ||
      !isFiniteNumber(range.high) ||
      range.low > range.high)
  ) {
    return false
  }

  if (!isValidRuleMeta(plan.ruleMeta)) return false

  return matchesStoredResult(plan)
}

const loadSavedPlans = () => {
  try {
    const raw = readStorage(SAVED_PLANS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isValidStoredPlan).slice(0, SAVED_PLAN_LIMIT)
  } catch {
    return []
  }
}

const nextPlanNumber = (plans) => {
  const usedNumbers = plans
    .map((plan) => {
      const match = /(\d+)\s*$/.exec(plan.name || '')
      return match ? Number(match[1]) : 0
    })
    .filter((value) => Number.isFinite(value))
  return usedNumbers.length ? Math.max(...usedNumbers) + 1 : plans.length + 1
}

/**
 * 本地方案：最多 3 个，存 localStorage；读取时做完整字段校验，损坏数据过滤。
 * 保存/对比/删除在这里，载入由组件结合表单与重算逻辑处理。
 */
export function useSavedPlans({ t, regionLabel, formatAmount, result, lastCalculation, isStale }) {
  const savedPlans = ref(loadSavedPlans())
  const confirmingDeleteId = ref('')

  const canSavePlan = computed(
    () =>
      Boolean(result.value && lastCalculation.value) &&
      !isStale.value &&
      savedPlans.value.length < SAVED_PLAN_LIMIT
  )

  const savePlan = () => {
    if (!canSavePlan.value) return
    const snapshot = lastCalculation.value
    const number = nextPlanNumber(savedPlans.value)
    const plan = {
      id: `plan-${Date.now()}-${number}`,
      name: `${t('planNamePrefix')} ${number}`,
      input: {
        region: snapshot.region,
        version: snapshot.version,
        averageSalary: snapshot.averageSalary,
        indexedSalary: snapshot.indexedSalary,
        contributionYears: snapshot.contributionYears,
        personalAccountBalance: snapshot.personalAccountBalance,
        retirementAge: snapshot.retirementAge,
        transitionYears: snapshot.transitionYears,
        virtualAccountAmount: snapshot.virtualAccountAmount ?? null,
      },
      result: {
        ...snapshot.result,
        factors: { ...(snapshot.result.factors || {}) },
      },
      estimateRange: snapshot.estimateRange ? { ...snapshot.estimateRange } : null,
      ruleMeta: snapshot.ruleMeta ? { ...snapshot.ruleMeta } : null,
      savedAt: new Date().toISOString(),
    }
    savedPlans.value = [...savedPlans.value, plan]
  }

  const requestDeletePlan = (id) => {
    confirmingDeleteId.value = id
  }

  const cancelDeletePlan = () => {
    confirmingDeleteId.value = ''
  }

  const deletePlan = (id) => {
    savedPlans.value = savedPlans.value.filter((plan) => plan.id !== id)
    if (confirmingDeleteId.value === id) confirmingDeleteId.value = ''
  }

  const planSummary = (plan) =>
    `${regionLabel(plan.input.region)} · ${plan.input.contributionYears}${t('unit.year')} · ${
      plan.input.retirementAge
    }${t('unit.age')} · ${formatAmount(plan.result.total)} ${t('yuan')}`

  const compareRows = computed(() => {
    const rows = [
      {
        key: 'region',
        label: t('region'),
        get: (plan) => regionLabel(plan.input.region),
      },
      {
        key: 'version',
        label: t('version'),
        get: (plan) => plan.input.version,
      },
      {
        key: 'averageSalary',
        label: t('averageSalary'),
        get: (plan) => formatAmount(plan.input.averageSalary),
      },
      {
        key: 'indexedSalary',
        label: t('indexedSalaryUsed'),
        get: (plan) => formatAmount(plan.result.indexedSalary),
      },
      {
        key: 'contributionYears',
        label: t('workYears'),
        get: (plan) => plan.input.contributionYears,
      },
      {
        key: 'personalAccountBalance',
        label: t('accountBalance'),
        get: (plan) => formatAmount(plan.input.personalAccountBalance),
      },
      {
        key: 'retirementAge',
        label: t('retirementAge'),
        get: (plan) => plan.input.retirementAge,
      },
      {
        key: 'transitionYears',
        label: t('transitionYears'),
        get: (plan) => plan.input.transitionYears,
      },
    ]
    const hasShanghaiPlan = savedPlans.value.some((plan) => plan.input.region === 'shanghai')
    if (hasShanghaiPlan) {
      rows.push({
        key: 'virtualAccountAmount',
        label: t('compareVirtualAccountAmount'),
        get: (plan) => {
          const amount = plan.input.virtualAccountAmount
          return amount === null || amount === undefined ? '—' : formatAmount(amount)
        },
      })
    }
    rows.push({
      key: 'total',
      label: t('resultTotal'),
      get: (plan) => formatAmount(plan.result.total),
    })
    return rows.map((row) => ({
      key: row.key,
      label: row.label,
      values: savedPlans.value.map((plan) => row.get(plan)),
    }))
  })

  const compareDelta = (plan, index) => {
    if (index === 0 || !savedPlans.value[0]) return '—'
    const delta = plan.result.total - savedPlans.value[0].result.total
    const sign = delta > 0 ? '+' : ''
    return `${sign}${delta.toFixed(2)} ${t('yuan')}`
  }

  watch(savedPlans, (plans) => writeStorage(SAVED_PLANS_STORAGE_KEY, JSON.stringify(plans)), {
    deep: true,
  })

  return {
    savedPlans,
    confirmingDeleteId,
    SAVED_PLAN_LIMIT,
    canSavePlan,
    savePlan,
    requestDeletePlan,
    cancelDeletePlan,
    deletePlan,
    planSummary,
    compareRows,
    compareDelta,
  }
}
