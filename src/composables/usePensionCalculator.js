import pensionRules from '@/data/rules.json'
import pensionRuleMeta from '@/data/ruleMeta.json'
import { isValidRule, isValidRuleMeta, TRANSITION_BASES } from '@/utils/schema'

/**
 * 国家统一的个人账户养老金计发月数表（40~70 岁）。
 * rules.json 里没配的年龄从这个表兜底，避免出现 NaN。
 */
const DEFAULT_DISTRIBUTION_MONTHS = {
  40: 233,
  41: 230,
  42: 226,
  43: 223,
  44: 220,
  45: 216,
  46: 212,
  47: 208,
  48: 204,
  49: 199,
  50: 195,
  51: 190,
  52: 185,
  53: 180,
  54: 175,
  55: 170,
  56: 164,
  57: 158,
  58: 152,
  59: 145,
  60: 139,
  61: 132,
  62: 125,
  63: 117,
  64: 109,
  65: 101,
  66: 93,
  67: 84,
  68: 75,
  69: 65,
  70: 56,
}

/** 退休年龄可选范围，与计发月数表一致 */
export const RETIREMENT_AGE_MIN = 40
export const RETIREMENT_AGE_MAX = 70

/**
 * 输入上限：挡住明显不合理的数值与浮点溢出。
 * 年限按整个职业生涯封顶；金额上限远超正常输入，只用于拦截溢出级数值。
 */
export const LIMITS = Object.freeze({
  contributionYears: 80,
  transitionYears: 80,
  averageSalary: 1e9,
  indexedSalary: 1e9,
  personalAccountBalance: 1e12,
  virtualAccountAmount: 1e9,
})

/** 表单默认值：组件初始化与重置共用，避免两处硬编码 */
export const DEFAULT_INPUTS = Object.freeze({
  averageSalary: 8000,
  indexedSalary: '',
  contributionYears: 30,
  personalAccountBalance: 120000,
  retirementAge: 60,
  transitionYears: 0,
  virtualAccountAmount: '',
})

const round2 = (value) => Math.round(value * 100) / 100

/**
 * 留空返回 fallback；非有限数字（NaN/Infinity/非数字字符串）也返回 fallback。
 * 校验层已拦截非法输入，这里只做取值兜底。
 */
const toNumber = (value, fallback = 0) => {
  if (value === '' || value === null || value === undefined) return fallback
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

const isBlank = (value) => value === '' || value === null || value === undefined

/**
 * 抛出带错误码的错误。错误码与 locales 里的 errors.<code> 一一对应，
 * 计算层只产出错误码，不产出任何自然语言文案。
 */
const fail = (code) => {
  const error = new Error(code)
  error.code = code
  throw error
}

/** 可用的地区列表 */
export function getRegions() {
  return Object.keys(pensionRules)
}

/** 某地区可用的规则版本（年份），按倒序排列 */
export function getVersions(region) {
  return Object.keys(pensionRules[region] || {}).sort((a, b) => Number(b) - Number(a))
}

/** 取某地区某年的规则，找不到时抛出 regionNotFound / versionNotFound */
export function getRules(region, version) {
  const regionRules = pensionRules[region]
  if (!regionRules) fail('regionNotFound')

  const rules = regionRules[version]
  if (!rules) fail('versionNotFound')
  if (!isValidRule(rules)) fail('invalidRule')

  return rules
}

/** 取规则元信息（更新时间、是否可能过时）；缺失时回落到仅含版本号的保守元信息 */
export function getRuleMeta(region, version) {
  const meta = pensionRuleMeta[region] && pensionRuleMeta[region][version]
  if (isValidRuleMeta(meta)) return meta
  return { updatedAt: String(version ?? ''), outdated: true }
}

/** 取计发月数：优先用规则里的配置，其次用国标表 */
export function getDistributionMonths(region, version, retirementAge) {
  const rules = getRules(region, version)
  const age = Number(retirementAge)
  const months =
    (rules.distributionMonths && rules.distributionMonths[age]) || DEFAULT_DISTRIBUTION_MONTHS[age]
  if (!months) fail('distributionMonths')
  return months
}

/**
 * 校验表单输入，返回 { 字段名: 错误码 }，全部合法时返回空对象。
 * 错误码与字段名同名，界面按 errors.<code> 取文案。
 * null 与 undefined 都按空表单处理，不抛原始 TypeError。
 */
export function validateInputs(input = {}) {
  const data = input ?? {}
  const errors = {}

  /**
   * 留空返回 null（是否合法由各字段自行决定）；
   * 填了但不是有限数字返回 NaN，让字段校验直接报错，而不是被 toNumber 静默吞成 0。
   */
  const raw = (field) => {
    const value = data[field]
    if (isBlank(value)) return null
    const n = Number(value)
    return Number.isFinite(n) ? n : NaN
  }

  const salary = raw('averageSalary')
  // 平均工资必填：留空、非数字、<= 0 或超上限都报错
  if (salary === null || Number.isNaN(salary) || salary <= 0 || salary > LIMITS.averageSalary) {
    errors.averageSalary = 'averageSalary'
  }

  // 指数化工资可留空（按指数 1.0 处理），填了必须是 (0, 上限] 内的数字，不再静默回退
  const indexed = raw('indexedSalary')
  if (
    indexed !== null &&
    (Number.isNaN(indexed) || indexed <= 0 || indexed > LIMITS.indexedSalary)
  ) {
    errors.indexedSalary = 'indexedSalary'
  }

  const years = raw('contributionYears')
  if (years !== null && (Number.isNaN(years) || years < 0 || years > LIMITS.contributionYears)) {
    errors.contributionYears = 'contributionYears'
  }

  const balance = raw('personalAccountBalance')
  if (
    balance !== null &&
    (Number.isNaN(balance) || balance < 0 || balance > LIMITS.personalAccountBalance)
  ) {
    errors.personalAccountBalance = 'personalAccountBalance'
  }

  const transition = raw('transitionYears')
  if (
    transition !== null &&
    (Number.isNaN(transition) || transition < 0 || transition > LIMITS.transitionYears)
  ) {
    errors.transitionYears = 'transitionYears'
  }

  // 唯一的跨字段校验：过渡性养老金只覆盖缴费年限内的视同缴费部分，
  // 过渡年限大于缴费年限没有意义。缴费年限留空按 0 参与比较（与计算口径一致）；
  // 缴费年限自身非法（负数/超上限/非数字）时只报字段错误，跳过交叉校验。
  const yearsUsable = !errors.contributionYears
  if (
    !errors.transitionYears &&
    yearsUsable &&
    transition !== null &&
    Number.isFinite(transition) &&
    transition > (years === null ? 0 : years)
  ) {
    errors.transitionYears = 'transitionYears'
  }

  const virtualAmount = raw('virtualAccountAmount')
  if (
    virtualAmount !== null &&
    (Number.isNaN(virtualAmount) ||
      virtualAmount < 0 ||
      virtualAmount > LIMITS.virtualAccountAmount)
  ) {
    errors.virtualAccountAmount = 'virtualAccountAmount'
  }

  const age = Number(data.retirementAge)
  if (
    !Number.isFinite(age) ||
    !Number.isInteger(age) ||
    age < RETIREMENT_AGE_MIN ||
    age > RETIREMENT_AGE_MAX
  ) {
    errors.retirementAge = 'retirementAge'
  }

  return errors
}

/**
 * 计算养老金，返回总额与三段式明细。
 *
 * 基础养老金   = (当地上年度在岗职工月平均工资 + 本人指数化月平均缴费工资) / 2 × 缴费年限 × 计发比例
 * 个人账户养老金 = 个人账户余额 / 计发月数
 * 过渡性养老金  = 过渡计发基数 × 过渡年限 × 过渡系数 × 覆盖比例
 *   过渡计发基数由 rules.json 的 transitionBase 决定：
 *   indexed（指数化工资，默认）/ average（当地平均工资，上海）/ averageAndIndexed（两者平均，重庆）
 * 虚账实记养老金 = 上海 1993–1997 年虚账实记金额 / virtualAccountDivisor（默认 120，选填，留空按 0）
 *
 * 本人指数化月平均缴费工资不填时按 1.0 的缴费指数处理，即等于平均工资。
 * 入参非法或规则缺失时抛出带 code 的错误，由调用方翻译。
 */
export function calculatePension(input = {}) {
  const data = input ?? {}
  const {
    averageSalary,
    indexedSalary,
    contributionYears,
    personalAccountBalance,
    retirementAge,
    transitionYears,
    virtualAccountAmount,
    selectedRegion,
    selectedVersion,
  } = data

  const firstError = Object.values(validateInputs(data))[0]
  if (firstError) fail(firstError)

  const rules = getRules(selectedRegion, selectedVersion)

  const average = toNumber(averageSalary)
  const indexed = isBlank(indexedSalary) ? average : toNumber(indexedSalary, average)
  const years = toNumber(contributionYears)
  const balance = toNumber(personalAccountBalance)
  const transition = toNumber(transitionYears)

  const months = getDistributionMonths(selectedRegion, selectedVersion, retirementAge)

  const basePensionFactor = toNumber(rules.basePensionFactor, 0.01)
  const transitionPensionFactor = toNumber(rules.transitionPensionFactor, 0.01)
  const transitionCoverage = toNumber(rules.transitionCoverage, 1)
  const transitionBase = TRANSITION_BASES.includes(rules.transitionBase)
    ? rules.transitionBase
    : 'indexed'
  const virtualAccountDivisor = toNumber(rules.virtualAccountDivisor, 120)
  const virtualAmount = selectedRegion === 'shanghai' ? toNumber(virtualAccountAmount) : 0
  const transitionBaseAmount =
    transitionBase === 'average'
      ? average
      : transitionBase === 'averageAndIndexed'
        ? (average + indexed) / 2
        : indexed

  const basePension = ((average + indexed) / 2) * years * basePensionFactor
  const personalPension = balance / months
  const transitionPension =
    transitionBaseAmount * transition * transitionPensionFactor * transitionCoverage
  const virtualAccountPension =
    selectedRegion === 'shanghai' ? virtualAmount / virtualAccountDivisor : 0

  const result = {
    total: round2(basePension + personalPension + transitionPension + virtualAccountPension),
    basePension: round2(basePension),
    personalPension: round2(personalPension),
    transitionPension: round2(transitionPension),
    virtualAccountPension: round2(virtualAccountPension),
    months,
    indexedSalary: round2(indexed),
    factors: {
      basePensionFactor,
      transitionPensionFactor,
      transitionCoverage,
      virtualAccountDivisor,
      transitionBase,
    },
  }

  // 上限校验之后仍可能因相乘溢出（如规则系数被配大），兜底不产出 Infinity/NaN
  const resultValues = [
    result.total,
    result.basePension,
    result.personalPension,
    result.transitionPension,
    result.virtualAccountPension,
  ]
  if (!resultValues.every((value) => Number.isFinite(value))) {
    fail('calculationOverflow')
  }

  return result
}

/**
 * 粗估参考区间：按缴费年限 ±1 年、个人账户余额 ±10% 浮动测算。
 * 仅用于表达估算不确定性，不代表统计置信区间或官方核定范围。
 */
export function estimatePensionRange(input = {}) {
  const data = input ?? {}
  const baseYears = toNumber(data.contributionYears)
  const baseBalance = toNumber(data.personalAccountBalance)
  const baseTransition = toNumber(data.transitionYears)

  const calc = (yearDelta, balanceFactor) => {
    const contributionYears = Math.max(0, Math.min(LIMITS.contributionYears, baseYears + yearDelta))
    const personalAccountBalance = Math.max(
      0,
      Math.min(LIMITS.personalAccountBalance, +(baseBalance * balanceFactor).toFixed(2))
    )
    return calculatePension({
      ...data,
      contributionYears,
      transitionYears: Math.min(baseTransition, contributionYears),
      personalAccountBalance,
    }).total
  }

  return {
    low: calc(-1, 0.9),
    high: calc(1, 1.1),
  }
}
