import { computed, ref, watch } from 'vue'
import { getRegions, getVersions, validateInputs } from '@/composables/usePensionCalculator'
import { readStorage, writeStorage } from '@/utils/storage'

export const SAVED_PLANS_STORAGE_KEY = 'pension-calculator.saved-plans.v1'
export const SAVED_PLAN_LIMIT = 3

const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value)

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
  if (Object.keys(validateInputs({ ...input })).length > 0) return false

  const result = plan.result
  if (!result || typeof result !== 'object') return false
  const numericResultKeys = [
    'total',
    'basePension',
    'personalPension',
    'transitionPension',
    'months',
    'indexedSalary',
  ]
  if (numericResultKeys.some((key) => !isFiniteNumber(result[key]))) return false
  const factors = result.factors
  if (!factors || typeof factors !== 'object') return false
  if (
    !['basePensionFactor', 'transitionPensionFactor', 'transitionCoverage'].every((key) =>
      isFiniteNumber(factors[key])
    )
  ) {
    return false
  }

  const range = plan.estimateRange
  if (
    range !== null &&
    (!range ||
      typeof range !== 'object' ||
      !isFiniteNumber(range.low) ||
      !isFiniteNumber(range.high))
  ) {
    return false
  }

  const meta = plan.ruleMeta
  if (
    !meta ||
    typeof meta !== 'object' ||
    typeof meta.updatedAt !== 'string' ||
    typeof meta.outdated !== 'boolean'
  ) {
    return false
  }

  return true
}

const loadSavedPlans = () => {
  try {
    const raw = readStorage(SAVED_PLANS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isValidStoredPlan).slice(0, SAVED_PLAN_LIMIT)
  } catch (error) {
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
      {
        key: 'total',
        label: t('resultTotal'),
        get: (plan) => formatAmount(plan.result.total),
      },
    ]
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
