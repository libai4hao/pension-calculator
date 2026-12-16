<template>
  <div ref="rootRef" class="pension-calculator">
    <header class="app-header">
      <div>
        <h1>{{ t('title') }}</h1>
        <p class="description">{{ t('description') }}</p>
      </div>
      <div class="lang-switch" role="group" :aria-label="t('language')">
        <button
          type="button"
          :class="{ active: locale === 'zh' }"
          :aria-pressed="locale === 'zh' ? 'true' : 'false'"
          @click="setLocale('zh')"
        >
          中文
        </button>
        <button
          type="button"
          :class="{ active: locale === 'en' }"
          :aria-pressed="locale === 'en' ? 'true' : 'false'"
          @click="setLocale('en')"
        >
          English
        </button>
      </div>
    </header>

    <form novalidate @submit.prevent="handleCalculate">
      <p class="guide">{{ t('guide') }}</p>
      <p class="privacy">{{ t('privacy') }}</p>

      <div class="form-row">
        <div class="form-group">
          <label for="region">{{ t('region') }}</label>
          <select id="region" v-model="selectedRegion" @change="handleRegionChange">
            <option v-for="region in regions" :key="region" :value="region">
              {{ regionLabel(region) }}
            </option>
          </select>
        </div>

        <div class="form-group">
          <label for="version">{{ t('version') }}</label>
          <select id="version" v-model="selectedVersion">
            <option v-for="version in versions" :key="version" :value="version">
              {{ version }}
            </option>
          </select>
          <p v-if="currentRuleMeta.outdated" class="rule-warning" role="note">
            {{ t('ruleOutdatedNotice', { version: selectedVersion }) }}
          </p>
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label for="averageSalary">{{ t('averageSalary') }}</label>
          <p class="field-hint">{{ t('hints.averageSalary') }}</p>
          <input
            id="averageSalary"
            v-model.number="form.averageSalary"
            type="number"
            min="0"
            step="any"
            :aria-invalid="errors.averageSalary ? 'true' : undefined"
            :aria-describedby="errors.averageSalary ? 'averageSalaryError' : undefined"
          />
          <span v-if="errors.averageSalary" id="averageSalaryError" class="error" role="alert">
            {{ errorText('averageSalary') }}
          </span>
        </div>

        <div class="form-group">
          <label for="indexedSalary">{{ t('indexedSalary') }}</label>
          <p class="field-hint">{{ t('hints.indexedSalary') }}</p>
          <input
            id="indexedSalary"
            v-model.number="form.indexedSalary"
            type="number"
            min="0"
            step="any"
            :placeholder="t('indexedSalaryPlaceholder')"
            :aria-invalid="errors.indexedSalary ? 'true' : undefined"
            :aria-describedby="errors.indexedSalary ? 'indexedSalaryError' : undefined"
          />
          <div class="inline-helper">
            <label for="indexedRatio" class="helper-label">{{ t('indexedHelperLabel') }}</label>
            <select id="indexedRatio" :value="indexedRatio" @change="applyIndexedRatio">
              <option value="">{{ t('indexedRatioPlaceholder') }}</option>
              <option
                v-for="option in indexedRatioOptions"
                :key="option.value"
                :value="option.value"
              >
                {{ option.label }}
              </option>
            </select>
          </div>
          <span v-if="errors.indexedSalary" id="indexedSalaryError" class="error" role="alert">
            {{ errorText('indexedSalary') }}
          </span>
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label for="contributionYears">{{ t('workYears') }}</label>
          <p class="field-hint">{{ t('hints.contributionYears') }}</p>
          <input
            id="contributionYears"
            v-model.number="form.contributionYears"
            type="number"
            min="0"
            step="any"
            :aria-invalid="errors.contributionYears ? 'true' : undefined"
            :aria-describedby="errors.contributionYears ? 'contributionYearsError' : undefined"
          />
          <span
            v-if="errors.contributionYears"
            id="contributionYearsError"
            class="error"
            role="alert"
          >
            {{ errorText('contributionYears') }}
          </span>
        </div>

        <div class="form-group">
          <label for="personalAccountBalance">{{ t('accountBalance') }}</label>
          <p class="field-hint">{{ t('hints.personalAccountBalance') }}</p>
          <input
            id="personalAccountBalance"
            v-model.number="form.personalAccountBalance"
            type="number"
            min="0"
            step="any"
            :aria-invalid="errors.personalAccountBalance ? 'true' : undefined"
            :aria-describedby="
              errors.personalAccountBalance ? 'personalAccountBalanceError' : undefined
            "
          />
          <span
            v-if="errors.personalAccountBalance"
            id="personalAccountBalanceError"
            class="error"
            role="alert"
          >
            {{ errorText('personalAccountBalance') }}
          </span>
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label for="retirementAge">{{ t('retirementAge') }}</label>
          <p class="field-hint">{{ t('hints.retirementAge') }}</p>
          <select
            id="retirementAge"
            v-model.number="form.retirementAge"
            :aria-invalid="errors.retirementAge ? 'true' : undefined"
            :aria-describedby="errors.retirementAge ? 'retirementAgeError' : undefined"
          >
            <option v-for="age in ageOptions" :key="age" :value="age">
              {{ age }} {{ t('unit.age') }}
            </option>
          </select>
          <span v-if="errors.retirementAge" id="retirementAgeError" class="error" role="alert">
            {{ errorText('retirementAge') }}
          </span>
        </div>

        <div class="form-group">
          <label for="transitionYears">{{ t('transitionYears') }}</label>
          <p class="field-hint">{{ t('hints.transitionYears') }}</p>
          <input
            id="transitionYears"
            v-model.number="form.transitionYears"
            type="number"
            min="0"
            step="any"
            :aria-invalid="errors.transitionYears ? 'true' : undefined"
            :aria-describedby="errors.transitionYears ? 'transitionYearsError' : undefined"
          />
          <span v-if="errors.transitionYears" id="transitionYearsError" class="error" role="alert">
            {{ errorText('transitionYears') }}
          </span>
        </div>
      </div>

      <div v-if="selectedRegion === 'shanghai'" class="form-row">
        <div class="form-group">
          <label for="virtualAccountAmount">{{ t('virtualAccountAmount') }}</label>
          <p class="field-hint">{{ t('hints.virtualAccountAmount') }}</p>
          <input
            id="virtualAccountAmount"
            v-model.number="form.virtualAccountAmount"
            type="number"
            min="0"
            step="any"
            :placeholder="t('virtualAccountPlaceholder')"
            :aria-invalid="errors.virtualAccountAmount ? 'true' : undefined"
            :aria-describedby="
              errors.virtualAccountAmount ? 'virtualAccountAmountError' : undefined
            "
          />
          <span
            v-if="errors.virtualAccountAmount"
            id="virtualAccountAmountError"
            class="error"
            role="alert"
          >
            {{ errorText('virtualAccountAmount') }}
          </span>
        </div>
      </div>

      <div class="actions">
        <button type="submit" class="primary">{{ t('calculate') }}</button>
        <button type="button" @click="resetForm">{{ t('reset') }}</button>
        <button type="button" @click="triggerImport">{{ t('importJson') }}</button>
        <input
          ref="importInputRef"
          class="file-input"
          type="file"
          accept="application/json,.json"
          @change="handleImportJson"
        />
      </div>

      <p v-if="importError" class="error" role="alert">{{ importError }}</p>
      <p v-if="ruleError" class="error" role="alert">{{ ruleError }}</p>
    </form>

    <div aria-live="polite">
      <section v-if="result" class="result">
        <h2>{{ t('resultTitle') }}</h2>

        <div v-if="isStale" class="stale-banner" role="alert">
          <span>{{ t('staleNotice') }}</span>
          <button
            type="button"
            class="small"
            data-html2canvas-ignore="true"
            @click="handleCalculate"
          >
            {{ t('recalculate') }}
          </button>
        </div>

        <p v-if="exportedAt" class="export-meta">
          {{ t('exportGeneratedAt', { time: exportedAt }) }}
        </p>

        <p class="total">
          <span>{{ t('resultTotal') }}</span>
          <strong>{{ formatAmount(result.total) }} {{ t('yuan') }}</strong>
        </p>

        <p v-if="lastCalculation && lastCalculation.estimateRange" class="range-box">
          {{
            t('rangeLabel', {
              low: formatAmount(lastCalculation.estimateRange.low),
              high: formatAmount(lastCalculation.estimateRange.high),
            })
          }}
          <span class="range-help">{{ t('rangeHelp') }}</span>
        </p>

        <ul class="breakdown">
          <li>
            <span>{{ t('basePension') }}</span>
            <span>{{ formatAmount(result.basePension) }} {{ t('yuan') }}</span>
          </li>
          <li>
            <span>{{ t('personalPension') }}</span>
            <span>{{ formatAmount(result.personalPension) }} {{ t('yuan') }}</span>
          </li>
          <li>
            <span>{{ t('transitionPension') }}</span>
            <span>{{ formatAmount(result.transitionPension) }} {{ t('yuan') }}</span>
          </li>
          <li v-if="lastCalculation && lastCalculation.region === 'shanghai'">
            <span>{{ t('virtualAccountPension') }}</span>
            <span>{{ formatAmount(result.virtualAccountPension) }} {{ t('yuan') }}</span>
          </li>
          <li>
            <span>{{ t('monthsUsed') }}</span>
            <span>{{ result.months }} {{ t('unit.month') }}</span>
          </li>
          <li>
            <span>{{ t('retirementAge') }}</span>
            <span>
              {{ lastCalculation ? lastCalculation.retirementAge : form.retirementAge }}
              {{ t('unit.age') }}
            </span>
          </li>
          <li>
            <span>{{ t('indexedSalaryUsed') }}</span>
            <span>{{ formatAmount(result.indexedSalary) }} {{ t('yuan') }}</span>
          </li>
        </ul>

        <div class="explain">
          <h3>{{ t('formulaTitle') }}</h3>
          <ul class="formula-list">
            <li v-for="step in calculationSteps" :key="step.key">{{ step.text }}</li>
          </ul>
        </div>

        <div v-if="lastCalculation" class="meta-box">
          <h3>{{ t('ruleInfoTitle') }}</h3>
          <ul class="meta-list">
            <li>
              {{
                t('ruleVersionUsed', {
                  region: regionLabel(lastCalculation.region),
                  version: lastCalculation.version,
                })
              }}
            </li>
            <li>
              {{ t('ruleUpdatedAt', { date: lastCalculation.ruleMeta.updatedAt }) }}
            </li>
            <li>{{ t('ruleSource') }}</li>
            <li>{{ t('assumption1') }}</li>
            <li>{{ t('assumption2') }}</li>
            <li>{{ t('assumption3') }}</li>
          </ul>
          <p v-if="lastCalculation.ruleMeta.outdated" class="rule-warning">
            {{ t('ruleOutdatedNote') }}
          </p>
        </div>

        <div class="actions" data-html2canvas-ignore="true">
          <button type="button" :disabled="!!exporting || isStale" @click="exportJson">
            {{ t('exportJson') }}
          </button>
          <button type="button" :disabled="!!exporting || isStale" @click="exportPng">
            {{ exporting === 'png' ? t('exporting') : t('exportPng') }}
          </button>
          <button type="button" :disabled="!!exporting || isStale" @click="exportPdf">
            {{ exporting === 'pdf' ? t('exporting') : t('exportPdf') }}
          </button>
        </div>

        <p v-if="exportError" class="error" role="alert">{{ exportError }}</p>
      </section>
    </div>

    <section class="saved-section" data-html2canvas-ignore="true">
      <h2>{{ t('savedTitle') }}</h2>
      <div class="saved-toolbar">
        <button type="button" class="primary" :disabled="!canSavePlan" @click="savePlan">
          {{ t('savePlan') }}
        </button>
        <span v-if="savedPlans.length >= SAVED_PLAN_LIMIT" class="field-hint">
          {{ t('planLimitReached') }}
        </span>
      </div>

      <p v-if="!savedPlans.length" class="field-hint">{{ t('savedEmpty') }}</p>
      <ul v-else class="saved-list">
        <li v-for="plan in savedPlans" :key="plan.id" class="saved-item">
          <div>
            <strong>{{ plan.name }}</strong>
            <span class="plan-summary">{{ planSummary(plan) }}</span>
          </div>
          <div class="saved-actions">
            <template v-if="confirmingDeleteId === plan.id">
              <button type="button" class="small danger" @click="deletePlan(plan.id)">
                {{ t('confirmDelete') }}
              </button>
              <button type="button" class="small" @click="cancelDeletePlan">
                {{ t('cancel') }}
              </button>
            </template>
            <template v-else>
              <button type="button" class="small" @click="loadPlan(plan)">
                {{ t('loadPlan') }}
              </button>
              <button type="button" class="small" @click="requestDeletePlan(plan.id)">
                {{ t('deletePlan') }}
              </button>
            </template>
          </div>
        </li>
      </ul>

      <div v-if="savedPlans.length >= 2" class="compare-box">
        <h3>{{ t('compareTitle') }}</h3>
        <div class="table-wrap">
          <table class="compare-table">
            <thead>
              <tr>
                <th scope="col">{{ t('compareMetric') }}</th>
                <th v-for="plan in savedPlans" :key="plan.id" scope="col">{{ plan.name }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in compareRows" :key="row.key">
                <th scope="row">{{ row.label }}</th>
                <td v-for="(value, index) in row.values" :key="index">{{ value }}</td>
              </tr>
              <tr class="delta-row">
                <th scope="row">{{ t('compareDelta') }}</th>
                <td v-for="(plan, index) in savedPlans" :key="plan.id">
                  {{ compareDelta(plan, index) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      <p v-else class="field-hint">{{ t('compareHint') }}</p>
    </section>

    <p class="disclaimer">{{ t('disclaimer') }}</p>
  </div>
</template>

<script>
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  DEFAULT_INPUTS,
  RETIREMENT_AGE_MAX,
  RETIREMENT_AGE_MIN,
  calculatePension,
  estimatePensionRange,
  getRegions,
  getRuleMeta,
  getVersions,
  validateInputs,
} from '@/composables/usePensionCalculator'
import { usePensionExport } from '@/composables/usePensionExport'
import { useSavedPlans } from '@/composables/useSavedPlans'
import { readStorage, writeStorage } from '@/utils/storage'

const LOCALE_STORAGE_KEY = 'pension-calculator.locale.v1'
const MAX_IMPORT_FILE_BYTES = 256 * 1024
const SNAPSHOT_KEYS = [
  'region',
  'version',
  'averageSalary',
  'indexedSalary',
  'contributionYears',
  'personalAccountBalance',
  'retirementAge',
  'transitionYears',
  'virtualAccountAmount',
]

const readFileText = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(reader.error || new Error('read failed'))
    reader.readAsText(file)
  })

const parseStrictNumber = (value) => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : NaN
  }
  return NaN
}

export default {
  name: 'PensionCalculator',
  setup() {
    const { t, te, locale } = useI18n()

    const savedLocale = readStorage(LOCALE_STORAGE_KEY)
    if (savedLocale === 'zh' || savedLocale === 'en') locale.value = savedLocale

    const regions = getRegions()
    const selectedRegion = ref(regions[0] || '')
    const versions = ref(getVersions(selectedRegion.value))
    const selectedVersion = ref(versions.value[0] || '')

    const form = reactive({ ...DEFAULT_INPUTS })
    const indexedRatio = ref('')
    const indexedRatioOptions = [
      { value: '0.6', label: '60%' },
      { value: '0.8', label: '80%' },
      { value: '1', label: '100%' },
      { value: '1.5', label: '150%' },
      { value: '2', label: '200%' },
      { value: '3', label: '300%' },
    ]

    const ageOptions = Array.from(
      { length: RETIREMENT_AGE_MAX - RETIREMENT_AGE_MIN + 1 },
      (_, index) => RETIREMENT_AGE_MIN + index
    )

    const result = ref(null)
    /** 本次成功计算对应的输入快照 + 结果，导出只读取它，避免与当前表单失配 */
    const lastCalculation = ref(null)
    const isStale = ref(false)
    const errors = ref({})
    const ruleError = ref('')
    const importError = ref('')
    const rootRef = ref(null)
    const importInputRef = ref(null)

    /** 文案缺失时回落到地区 key，避免下拉框显示成 regions.xxx */
    const regionLabel = (region) => (te(`regions.${region}`) ? t(`regions.${region}`) : region)

    /** 错误码转文案，缺文案时回落到 errors.unknown */
    const messageOf = (code) => {
      const key = code ? `errors.${code}` : 'errors.unknown'
      return te(key) ? t(key) : t('errors.unknown')
    }

    const errorText = (field) => messageOf(errors.value[field])

    const formatAmount = (value) => Number(value).toFixed(2)

    const formatPercent = (value) => `${+(Number(value) * 100).toFixed(4)}%`

    const calculationSteps = computed(() => {
      if (!result.value || !lastCalculation.value) return []
      const snapshot = lastCalculation.value
      const factors = result.value.factors || {}
      return [
        {
          key: 'base',
          text: t('formulas.base', {
            average: formatAmount(snapshot.averageSalary),
            indexed: formatAmount(result.value.indexedSalary),
            years: snapshot.contributionYears,
            factor: formatPercent(factors.basePensionFactor ?? 0.01),
            amount: formatAmount(result.value.basePension),
          }),
        },
        {
          key: 'personal',
          text: t('formulas.personal', {
            balance: formatAmount(snapshot.personalAccountBalance),
            months: result.value.months,
            amount: formatAmount(result.value.personalPension),
          }),
        },
        {
          key: 'transition',
          text: t(
            factors.transitionBase === 'average'
              ? 'formulas.transitionAverage'
              : factors.transitionBase === 'averageAndIndexed'
                ? 'formulas.transitionAverageAndIndexed'
                : 'formulas.transition',
            {
              average: formatAmount(snapshot.averageSalary),
              indexed: formatAmount(result.value.indexedSalary),
              years: snapshot.transitionYears,
              factor: formatPercent(factors.transitionPensionFactor ?? 0.01),
              coverage: formatPercent(factors.transitionCoverage ?? 1),
              amount: formatAmount(result.value.transitionPension),
            }
          ),
        },
        ...(snapshot.region === 'shanghai' && Number(snapshot.virtualAccountAmount) > 0
          ? [
              {
                key: 'virtualAccount',
                text: t('formulas.virtualAccount', {
                  amount: formatAmount(snapshot.virtualAccountAmount),
                  months: factors.virtualAccountDivisor ?? 120,
                  result: formatAmount(result.value.virtualAccountPension),
                }),
              },
            ]
          : []),
      ]
    })

    const { exportedAt, exporting, exportError, exportJson, exportPng, exportPdf } =
      usePensionExport({
        t,
        locale,
        rootRef,
        result,
        lastCalculation,
        isStale,
        messageOf,
        regionLabel,
        calculationSteps,
      })

    const {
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
    } = useSavedPlans({
      t,
      regionLabel,
      formatAmount,
      result,
      lastCalculation,
      isStale,
    })

    const setLocale = (next) => {
      if (next !== 'zh' && next !== 'en') return
      locale.value = next
      writeStorage(LOCALE_STORAGE_KEY, next)
    }

    // 切换语言时同步 <html lang> 与页面标题，避免屏幕阅读器/浏览器标签继续沿用旧语言
    watch(
      locale,
      (next) => {
        if (typeof document === 'undefined') return
        document.documentElement.lang = next === 'en' ? 'en' : 'zh-CN'
        document.title = t('title')
      },
      { immediate: true }
    )

    const validate = () => {
      errors.value = validateInputs(form)
      return Object.keys(errors.value).length === 0
    }

    const buildInputSnapshot = () => ({
      region: selectedRegion.value,
      version: selectedVersion.value,
      averageSalary: Number(form.averageSalary),
      indexedSalary:
        form.indexedSalary === '' || form.indexedSalary === null || form.indexedSalary === undefined
          ? null
          : Number(form.indexedSalary),
      contributionYears: Number(form.contributionYears),
      personalAccountBalance: Number(form.personalAccountBalance),
      retirementAge: Number(form.retirementAge),
      transitionYears: Number(form.transitionYears),
      virtualAccountAmount:
        selectedRegion.value !== 'shanghai' ||
        form.virtualAccountAmount === '' ||
        form.virtualAccountAmount === null ||
        form.virtualAccountAmount === undefined
          ? null
          : Number(form.virtualAccountAmount),
    })

    const applyIndexedRatio = (event) => {
      const value = event && event.target ? event.target.value : indexedRatio.value
      const ratio = Number(value)
      if (!ratio) {
        indexedRatio.value = ''
        return
      }
      const average = Number(form.averageSalary)
      if (!Number.isFinite(average) || average <= 0) {
        errors.value = { ...errors.value, averageSalary: 'averageSalary' }
        indexedRatio.value = ''
        if (event && event.target) event.target.value = ''
        return
      }
      form.indexedSalary = Math.round(average * ratio * 100) / 100
      indexedRatio.value = value
    }

    // 平均工资改动后清除已选档次，提示用户重新选择（不覆盖已填入的指数化工资）
    watch(
      () => form.averageSalary,
      () => {
        if (indexedRatio.value) indexedRatio.value = ''
      }
    )

    const handleCalculate = () => {
      ruleError.value = ''
      exportError.value = ''
      importError.value = ''
      result.value = null
      lastCalculation.value = null
      isStale.value = false
      exportedAt.value = ''
      if (!validate()) return

      try {
        const input = {
          ...form,
          selectedRegion: selectedRegion.value,
          selectedVersion: selectedVersion.value,
        }
        const calculated = calculatePension(input)
        let estimateRange = null
        try {
          estimateRange = estimatePensionRange(input)
        } catch {
          estimateRange = null
        }
        result.value = calculated
        lastCalculation.value = {
          ...buildInputSnapshot(),
          result: calculated,
          estimateRange,
          ruleMeta: { ...getRuleMeta(selectedRegion.value, selectedVersion.value) },
        }
      } catch (error) {
        ruleError.value = messageOf(error.code)
      }
    }

    const handleRegionChange = () => {
      versions.value = getVersions(selectedRegion.value)
      selectedVersion.value = versions.value[0] || ''
      indexedRatio.value = ''
      if (selectedRegion.value !== 'shanghai') form.virtualAccountAmount = ''
      if (errors.value.virtualAccountAmount) {
        delete errors.value.virtualAccountAmount
      }
      result.value = null
      lastCalculation.value = null
      isStale.value = false
      exportedAt.value = ''
      ruleError.value = ''
      exportError.value = ''
      importError.value = ''
    }

    const resetForm = () => {
      Object.assign(form, DEFAULT_INPUTS)
      indexedRatio.value = ''
      result.value = null
      lastCalculation.value = null
      isStale.value = false
      exportedAt.value = ''
      errors.value = {}
      ruleError.value = ''
      exportError.value = ''
      importError.value = ''
    }

    // 表单字段或规则年份变化后保留旧结果供参考，但标记过期并禁用导出，避免“新输入配旧结果”
    watch(
      () => [
        form.averageSalary,
        form.indexedSalary,
        form.contributionYears,
        form.personalAccountBalance,
        form.retirementAge,
        form.transitionYears,
        form.virtualAccountAmount,
        selectedRegion.value,
        selectedVersion.value,
      ],
      () => {
        if (!lastCalculation.value) {
          isStale.value = false
          return
        }
        const current = buildInputSnapshot()
        const same = SNAPSHOT_KEYS.every((key) => current[key] === lastCalculation.value[key])
        isStale.value = !same
        if (!same) exportedAt.value = ''
      }
    )

    const currentRuleMeta = computed(() => getRuleMeta(selectedRegion.value, selectedVersion.value))

    const loadPlan = (plan) => {
      confirmingDeleteId.value = ''
      if (!plan || !plan.input) return
      const region = plan.input.region
      const version = String(plan.input.version ?? '')
      if (!regions.includes(region) || !getVersions(region).includes(version)) {
        ruleError.value = messageOf(regions.includes(region) ? 'versionNotFound' : 'regionNotFound')
        return
      }
      selectedRegion.value = region
      versions.value = getVersions(region)
      selectedVersion.value = version
      form.averageSalary = plan.input.averageSalary
      form.indexedSalary =
        plan.input.indexedSalary === null || plan.input.indexedSalary === undefined
          ? ''
          : plan.input.indexedSalary
      form.contributionYears = plan.input.contributionYears
      form.personalAccountBalance = plan.input.personalAccountBalance
      form.retirementAge = plan.input.retirementAge
      form.transitionYears = plan.input.transitionYears
      form.virtualAccountAmount =
        region === 'shanghai' &&
        plan.input.virtualAccountAmount !== null &&
        plan.input.virtualAccountAmount !== undefined
          ? plan.input.virtualAccountAmount
          : ''
      indexedRatio.value = ''
      handleCalculate()
    }

    const triggerImport = () => {
      if (importInputRef.value) importInputRef.value.click()
    }

    const normalizeImportedPayload = (payload) => {
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        throw new Error('invalid payload')
      }
      const region = typeof payload.region === 'string' ? payload.region : ''
      const version =
        typeof payload.version === 'string' || typeof payload.version === 'number'
          ? String(payload.version)
          : ''
      if (!regions.includes(region) || !getVersions(region).includes(version)) {
        throw new Error('invalid region or version')
      }

      const requiredNumbers = {}
      for (const field of [
        'averageSalary',
        'contributionYears',
        'personalAccountBalance',
        'retirementAge',
      ]) {
        const value = parseStrictNumber(payload[field])
        if (!Number.isFinite(value)) throw new Error(`invalid ${field}`)
        requiredNumbers[field] = value
      }
      const indexedSalary =
        payload.indexedSalary === undefined ||
        payload.indexedSalary === null ||
        payload.indexedSalary === ''
          ? null
          : parseStrictNumber(payload.indexedSalary)
      if (indexedSalary !== null && !Number.isFinite(indexedSalary)) {
        throw new Error('invalid indexedSalary')
      }
      const transitionYears =
        payload.transitionYears === undefined ||
        payload.transitionYears === null ||
        payload.transitionYears === ''
          ? 0
          : parseStrictNumber(payload.transitionYears)
      if (!Number.isFinite(transitionYears)) throw new Error('invalid transitionYears')
      const virtualAccountAmount =
        payload.virtualAccountAmount === undefined ||
        payload.virtualAccountAmount === null ||
        payload.virtualAccountAmount === ''
          ? null
          : parseStrictNumber(payload.virtualAccountAmount)
      if (virtualAccountAmount !== null && !Number.isFinite(virtualAccountAmount)) {
        throw new Error('invalid virtualAccountAmount')
      }

      const fields = {
        ...requiredNumbers,
        indexedSalary,
        transitionYears,
        virtualAccountAmount: region === 'shanghai' ? virtualAccountAmount : null,
      }
      if (Object.keys(validateInputs(fields)).length > 0) {
        throw new Error('invalid values')
      }
      return { region, version, fields }
    }

    const applyImportedPayload = (payload) => {
      // 全部校验通过后再一次性回填，避免非法 JSON 把表单改成半残状态
      const { region, version, fields } = normalizeImportedPayload(payload)
      selectedRegion.value = region
      versions.value = getVersions(region)
      selectedVersion.value = version
      form.averageSalary = fields.averageSalary
      form.indexedSalary = fields.indexedSalary === null ? '' : fields.indexedSalary
      form.contributionYears = fields.contributionYears
      form.personalAccountBalance = fields.personalAccountBalance
      form.retirementAge = fields.retirementAge
      form.transitionYears = fields.transitionYears
      form.virtualAccountAmount =
        fields.virtualAccountAmount === null ? '' : fields.virtualAccountAmount
      indexedRatio.value = ''
      handleCalculate()
    }

    const handleImportJson = async (event) => {
      const input = event && event.target
      const file = input && input.files && input.files[0]
      if (!file) return
      importError.value = ''
      if (file.size > MAX_IMPORT_FILE_BYTES) {
        importError.value = messageOf('importTooLarge')
        if (input) input.value = ''
        return
      }
      try {
        const text = await readFileText(file)
        const payload = JSON.parse(text)
        applyImportedPayload(payload)
      } catch {
        importError.value = messageOf('importFailed')
      } finally {
        if (input) input.value = ''
      }
    }

    return {
      t,
      locale,
      setLocale,
      regions,
      versions,
      selectedRegion,
      selectedVersion,
      currentRuleMeta,
      form,
      indexedRatio,
      indexedRatioOptions,
      ageOptions,
      result,
      lastCalculation,
      estimateRange: computed(() =>
        lastCalculation.value ? lastCalculation.value.estimateRange : null
      ),
      isStale,
      exportedAt,
      calculationSteps,
      errors,
      ruleError,
      exportError,
      importError,
      exporting,
      rootRef,
      importInputRef,
      savedPlans,
      confirmingDeleteId,
      SAVED_PLAN_LIMIT,
      canSavePlan,
      regionLabel,
      errorText,
      formatAmount,
      applyIndexedRatio,
      handleCalculate,
      handleRegionChange,
      resetForm,
      triggerImport,
      handleImportJson,
      savePlan,
      loadPlan,
      requestDeletePlan,
      cancelDeletePlan,
      deletePlan,
      planSummary,
      compareRows,
      compareDelta,
      exportJson,
      exportPng,
      exportPdf,
    }
  },
}
</script>

<style scoped>
.pension-calculator {
  max-width: 720px;
  margin: 0 auto;
  padding: 2rem;
  background-color: #f9f9f9;
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  text-align: left;
}

.app-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
  flex-wrap: wrap;
}

header h1 {
  margin-bottom: 0.25rem;
}

.description {
  color: #666;
  margin-top: 0;
}

.lang-switch {
  display: flex;
  gap: 0.25rem;
  flex-shrink: 0;
}

.lang-switch button {
  padding: 0.25rem 0.55rem;
  font-size: 0.8rem;
}

.lang-switch button.active {
  background: #4a6cf7;
  color: #fff;
}

.guide {
  font-size: 0.875rem;
  color: #666;
  background: #f0f4ff;
  border-left: 3px solid #4a6cf7;
  padding: 0.5rem 0.75rem;
  margin-bottom: 0.5rem;
}

.privacy {
  font-size: 0.8rem;
  color: #666;
  margin: 0 0 1rem;
}

.form-row {
  display: flex;
  gap: 1rem;
  flex-wrap: wrap;
}

.form-group {
  flex: 1 1 240px;
  margin-bottom: 1rem;
  display: flex;
  flex-direction: column;
}

label {
  font-size: 0.875rem;
  margin-bottom: 0.35rem;
  color: #333;
}

.field-hint {
  margin: 0 0 0.35rem;
  font-size: 0.78rem;
  line-height: 1.45;
  color: #6b7280;
}

input,
select {
  padding: 0.5rem;
  border: 1px solid #ccc;
  border-radius: 4px;
  font-size: 0.95rem;
  background: #fff;
}

.inline-helper {
  margin-top: 0.45rem;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.helper-label {
  font-size: 0.78rem;
  color: #4b5563;
  margin: 0;
}

.file-input {
  display: none;
}

.rule-warning {
  margin: 0.35rem 0 0;
  padding: 0.35rem 0.5rem;
  font-size: 0.78rem;
  line-height: 1.45;
  color: #92400e;
  background: #fffbeb;
  border: 1px solid #fde68a;
  border-radius: 4px;
}

.error {
  color: #d93025;
  font-size: 0.8rem;
  margin-top: 0.25rem;
}

.actions {
  display: flex;
  gap: 0.75rem;
  flex-wrap: wrap;
  margin-top: 0.5rem;
}

button {
  padding: 0.5rem 1.1rem;
  border: 1px solid #4a6cf7;
  background: #fff;
  color: #4a6cf7;
  border-radius: 4px;
  cursor: pointer;
  font-size: 0.95rem;
}

button.small {
  padding: 0.3rem 0.65rem;
  font-size: 0.8rem;
}

button.primary {
  background: #4a6cf7;
  color: #fff;
}

button:disabled {
  border-color: #c7c7c7;
  color: #9a9a9a;
  cursor: not-allowed;
}

button.primary:disabled {
  background: #c7c7c7;
  color: #fff;
}

.result {
  margin-top: 2rem;
  border-top: 1px solid #e0e0e0;
  padding-top: 1.25rem;
}

.stale-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
  margin-bottom: 0.75rem;
  padding: 0.6rem 0.75rem;
  color: #92400e;
  background: #fffbeb;
  border: 1px solid #fde68a;
  border-radius: 4px;
  font-size: 0.85rem;
}

.export-meta {
  margin: 0 0 0.5rem;
  color: #6b7280;
  font-size: 0.78rem;
}

.result .total {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  font-size: 1.05rem;
  margin: 0.5rem 0 0.5rem;
}

.result .total strong {
  font-size: 1.5rem;
  color: #d93025;
}

.range-box {
  margin: 0 0 1rem;
  padding: 0.5rem 0.65rem;
  font-size: 0.85rem;
  color: #374151;
  background: #f9fafb;
  border: 1px dashed #d1d5db;
  border-radius: 4px;
}

.range-help {
  display: block;
  margin-top: 0.2rem;
  color: #6b7280;
  font-size: 0.76rem;
}

.breakdown {
  list-style: none;
  padding: 0;
  margin: 0 0 1rem;
}

.breakdown li {
  display: flex;
  justify-content: space-between;
  padding: 0.4rem 0;
  border-bottom: 1px dashed #e0e0e0;
  font-size: 0.95rem;
}

.explain,
.meta-box {
  margin: 0 0 1rem;
  padding: 0.65rem 0.75rem;
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 4px;
}

.explain h3,
.meta-box h3,
.compare-box h3 {
  margin: 0 0 0.45rem;
  font-size: 0.9rem;
  color: #374151;
}

.formula-list,
.meta-list {
  margin: 0;
  padding-left: 1.1rem;
  font-size: 0.8rem;
  line-height: 1.6;
  color: #4b5563;
}

.saved-section {
  margin-top: 2rem;
  border-top: 1px solid #e0e0e0;
  padding-top: 1.25rem;
}

.saved-section h2 {
  margin-top: 0;
}

.saved-toolbar {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
  margin-bottom: 0.5rem;
}

.saved-list {
  list-style: none;
  padding: 0;
  margin: 0.5rem 0 0;
}

.saved-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
  padding: 0.6rem 0;
  border-bottom: 1px dashed #e0e0e0;
}

.plan-summary {
  display: block;
  margin-top: 0.2rem;
  color: #6b7280;
  font-size: 0.8rem;
}

.saved-actions {
  display: flex;
  gap: 0.4rem;
}

.saved-actions button.danger {
  border-color: #d93025;
  color: #d93025;
}

.compare-box {
  margin-top: 1rem;
}

.table-wrap {
  overflow-x: auto;
}

.compare-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.8rem;
}

.compare-table th,
.compare-table td {
  padding: 0.4rem 0.5rem;
  border: 1px solid #e5e7eb;
  text-align: left;
  white-space: nowrap;
}

.compare-table thead th {
  background: #f3f4f6;
}

.delta-row td,
.delta-row th {
  background: #f9fafb;
  font-weight: 600;
}

.disclaimer {
  margin: 1.5rem 0 0;
  padding-top: 0.75rem;
  border-top: 1px solid #e0e0e0;
  color: #666;
  font-size: 0.8rem;
  line-height: 1.5;
}

@media (max-width: 600px) {
  .pension-calculator {
    padding: 0.875rem;
    border-radius: 4px;
  }

  .form-group {
    flex-basis: 100%;
  }

  input,
  select {
    width: 100%;
    box-sizing: border-box;
    min-height: 40px;
  }

  button {
    min-height: 40px;
  }

  .result .total,
  .breakdown li {
    flex-wrap: wrap;
    gap: 0.25rem 0.75rem;
  }

  .saved-actions {
    flex-wrap: wrap;
  }

  .compare-table th,
  .compare-table td {
    padding: 0.35rem 0.4rem;
    font-size: 0.75rem;
  }
}
</style>
