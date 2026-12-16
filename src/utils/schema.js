/**
 * 规则与存储数据的运行时 schema 校验。
 * 逻辑层不依赖 TypeScript 编译，靠这些小函数在边界处兜底，避免手写校验漂移。
 */
export const TRANSITION_BASES = Object.freeze(['indexed', 'average', 'averageAndIndexed'])

export const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

export const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value)

const isOptionalPositiveNumber = (value) =>
  value === undefined || (isFiniteNumber(value) && value > 0)

/** 校验单条养老金计算规则；缺省字段允许走计算层默认值 */
export const isValidRule = (rule) => {
  if (!isPlainObject(rule)) return false
  if (!isOptionalPositiveNumber(rule.basePensionFactor)) return false
  if (!isOptionalPositiveNumber(rule.transitionPensionFactor)) return false
  if (!isOptionalPositiveNumber(rule.virtualAccountDivisor)) return false
  if (
    rule.transitionCoverage !== undefined &&
    (!isFiniteNumber(rule.transitionCoverage) ||
      rule.transitionCoverage <= 0 ||
      rule.transitionCoverage > 1)
  ) {
    return false
  }
  if (rule.transitionBase !== undefined && !TRANSITION_BASES.includes(rule.transitionBase)) {
    return false
  }
  if (rule.distributionMonths !== undefined) {
    if (!isPlainObject(rule.distributionMonths)) return false
    for (const [age, months] of Object.entries(rule.distributionMonths)) {
      const ageNumber = Number(age)
      if (!Number.isInteger(ageNumber) || ageNumber <= 0) return false
      if (!isFiniteNumber(months) || months <= 0) return false
    }
  }
  return true
}

/** 校验规则元信息：用于界面展示更新时间与过时提示 */
export const isValidRuleMeta = (meta) =>
  isPlainObject(meta) &&
  typeof meta.updatedAt === 'string' &&
  meta.updatedAt.length > 0 &&
  typeof meta.outdated === 'boolean'
