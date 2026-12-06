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

/** 可用的地区列表 */
export function getRegions() {
  return Object.keys(pensionRules)
}

/** 某地区可用的规则版本（年份），按倒序排列 */
export function getVersions(region) {
  return Object.keys(pensionRules[region] || {}).sort((a, b) => Number(b) - Number(a))
}

/** 取某地区某年的规则，找不到时抛出可读的错误 */
export function getRules(region, version) {
  const regionRules = pensionRules[region]
  if (!regionRules) {
    throw new Error(`未配置该地区的计算规则: ${region}`)
  }
  const rules = regionRules[version]
  if (!rules) {
    throw new Error(`未配置该年份的计算规则: ${region} / ${version}`)
  }
  return rules
}

/** 取计发月数：优先用规则里的配置，其次用国标表 */
export function getDistributionMonths(region, version, retirementAge) {
  const rules = getRules(region, version)
  const age = Number(retirementAge)
  const fromRules = rules.distributionMonths && rules.distributionMonths[age]
  const months = fromRules || DEFAULT_DISTRIBUTION_MONTHS[age]
  if (!months) {
    throw new Error(`不支持该退休年龄的计发月数: ${age}`)
  }
  return months
}

const round2 = (value) => Math.round(value * 100) / 100

const toNumber = (value, fallback = 0) => {
  if (value === '' || value === null || value === undefined) return fallback
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

/**
 * 计算养老金，返回总额与三段式明细。
 *
 * 基础养老金   = (全省上年度在岗职工月平均工资 + 本人指数化月平均缴费工资) / 2 × 缴费年限 × 计发比例
 * 个人账户养老金 = 个人账户余额 / 计发月数
 * 过渡性养老金  = 本人指数化月平均缴费工资 × 过渡年限 × 过渡系数
 *
 * 本人指数化月平均缴费工资不填时按 1.0 的缴费指数处理，即等于平均工资。
 */
export function calculatePension({
  averageSalary,
  indexedSalary,
  contributionYears,
  personalAccountBalance,
  retirementAge,
  transitionYears,
  selectedRegion,
  selectedVersion,
}) {
  const rules = getRules(selectedRegion, selectedVersion)

  const average = toNumber(averageSalary)
  if (average <= 0) {
    throw new Error('平均工资必须大于 0')
  }

  const years = toNumber(contributionYears)
  if (years < 0) {
    throw new Error('缴费年限不能为负数')
  }

  const balance = toNumber(personalAccountBalance)
  if (balance < 0) {
    throw new Error('个人账户余额不能为负数')
  }

  const indexed =
    indexedSalary === undefined || indexedSalary === null || indexedSalary === ''
      ? average
      : toNumber(indexedSalary, average)

  const transition = toNumber(transitionYears)
  if (transition < 0) {
    throw new Error('过渡年限不能为负数')
  }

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
  return { calculatePension, getRegions, getVersions, getRules, getDistributionMonths }
}
