import pensionRules from '@/data/rules.json'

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

/** 表单默认值：组件初始化与重置共用，避免两处硬编码 */
export const DEFAULT_INPUTS = Object.freeze({
  averageSalary: 8000,
  indexedSalary: '',
  contributionYears: 30,
  personalAccountBalance: 120000,
  retirementAge: 60,
  transitionYears: 0,
})

const round2 = (value) => Math.round(value * 100) / 100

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

  return rules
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
 */
export function validateInputs(input = {}) {
  const errors = {}

  if (!(toNumber(input.averageSalary) > 0)) {
    errors.averageSalary = 'averageSalary'
  }
  if (toNumber(input.contributionYears) < 0) {
    errors.contributionYears = 'contributionYears'
  }
  if (toNumber(input.personalAccountBalance) < 0) {
    errors.personalAccountBalance = 'personalAccountBalance'
  }
  if (toNumber(input.transitionYears) < 0) {
    errors.transitionYears = 'transitionYears'
  }

  const age = Number(input.retirementAge)
  if (!Number.isFinite(age) || age < RETIREMENT_AGE_MIN || age > RETIREMENT_AGE_MAX) {
    errors.retirementAge = 'retirementAge'
  }

  // 指数化工资可以留空（按指数 1.0 处理），但填了就必须是正数，不再静默回退
  if (!isBlank(input.indexedSalary) && !(toNumber(input.indexedSalary, NaN) > 0)) {
    errors.indexedSalary = 'indexedSalary'
  }

  return errors
}

/**
 * 计算养老金，返回总额与三段式明细。
 *
 * 基础养老金   = (全省上年度在岗职工月平均工资 + 本人指数化月平均缴费工资) / 2 × 缴费年限 × 计发比例
 * 个人账户养老金 = 个人账户余额 / 计发月数
 * 过渡性养老金  = 本人指数化月平均缴费工资 × 过渡年限 × 过渡系数 × 覆盖比例
 *
 * 本人指数化月平均缴费工资不填时按 1.0 的缴费指数处理，即等于平均工资。
 * 入参非法或规则缺失时抛出带 code 的错误，由调用方翻译。
 */
export function calculatePension(input = {}) {
  const {
    averageSalary,
    indexedSalary,
    contributionYears,
    personalAccountBalance,
    retirementAge,
    transitionYears,
    selectedRegion,
    selectedVersion,
  } = input

  const firstError = Object.values(validateInputs(input))[0]
  if (firstError) fail(firstError)

  const rules = getRules(selectedRegion, selectedVersion)

  const average = toNumber(averageSalary)
  const indexed = isBlank(indexedSalary) ? average : toNumber(indexedSalary, average)
  const years = toNumber(contributionYears)
  const balance = toNumber(personalAccountBalance)
  const transition = toNumber(transitionYears)

  const months = getDistributionMonths(selectedRegion, selectedVersion, retirementAge)

  const basePension = ((average + indexed) / 2) * years * toNumber(rules.basePensionFactor, 0.01)
  const personalPension = balance / months
  const transitionPension =
    indexed *
    transition *
    toNumber(rules.transitionPensionFactor, 0.01) *
    toNumber(rules.transitionCoverage, 1)

  return {
    total: round2(basePension + personalPension + transitionPension),
    basePension: round2(basePension),
    personalPension: round2(personalPension),
    transitionPension: round2(transitionPension),
    months,
    indexedSalary: round2(indexed),
  }
}

/** 组合式函数入口，保持原有调用方式可用 */
export default function usePensionCalculator() {
  return {
    calculatePension,
    getRegions,
    getVersions,
    getRules,
    getDistributionMonths,
    validateInputs,
  }
}
