<template>
  <div ref="rootRef" class="pension-calculator">
    <header>
      <h1>{{ t('title') }}</h1>
      <p class="description">{{ t('description') }}</p>
    </header>

    <form novalidate @submit.prevent="handleCalculate">
      <p class="guide">{{ t('guide') }}</p>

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
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label for="averageSalary">{{ t('averageSalary') }}</label>
          <input
            id="averageSalary"
            v-model.number="form.averageSalary"
            type="number"
            min="0"
            step="any"
          />
          <span v-if="errors.averageSalary" class="error">{{ errorText('averageSalary') }}</span>
        </div>

        <div class="form-group">
          <label for="indexedSalary">{{ t('indexedSalary') }}</label>
          <input
            id="indexedSalary"
            v-model.number="form.indexedSalary"
            type="number"
            min="0"
            step="any"
            :placeholder="t('indexedSalaryPlaceholder')"
          />
          <span v-if="errors.indexedSalary" class="error">{{ errorText('indexedSalary') }}</span>
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label for="contributionYears">{{ t('workYears') }}</label>
          <input
            id="contributionYears"
            v-model.number="form.contributionYears"
            type="number"
            min="0"
            step="any"
          />
          <span v-if="errors.contributionYears" class="error">
            {{ errorText('contributionYears') }}
          </span>
        </div>

        <div class="form-group">
          <label for="personalAccountBalance">{{ t('accountBalance') }}</label>
          <input
            id="personalAccountBalance"
            v-model.number="form.personalAccountBalance"
            type="number"
            min="0"
            step="any"
          />
          <span v-if="errors.personalAccountBalance" class="error">
            {{ errorText('personalAccountBalance') }}
          </span>
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label for="retirementAge">{{ t('retirementAge') }}</label>
          <select id="retirementAge" v-model.number="form.retirementAge">
            <option v-for="age in ageOptions" :key="age" :value="age">
              {{ age }} {{ t('unit.age') }}
            </option>
          </select>
          <span v-if="errors.retirementAge" class="error">{{ errorText('retirementAge') }}</span>
        </div>

        <div class="form-group">
          <label for="transitionYears">{{ t('transitionYears') }}</label>
          <input
            id="transitionYears"
            v-model.number="form.transitionYears"
            type="number"
            min="0"
            step="any"
          />
          <span v-if="errors.transitionYears" class="error">
            {{ errorText('transitionYears') }}
          </span>
        </div>
      </div>

      <div class="actions">
        <button type="submit" class="primary">{{ t('calculate') }}</button>
        <button type="button" @click="resetForm">{{ t('reset') }}</button>
      </div>

      <p v-if="ruleError" class="error">{{ ruleError }}</p>
    </form>

    <section v-if="result" class="result">
      <h2>{{ t('resultTitle') }}</h2>
      <p class="total">
        <span>{{ t('resultTotal') }}</span>
        <strong>{{ formatAmount(result.total) }} {{ t('yuan') }}</strong>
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
        <li>
          <span>{{ t('monthsUsed') }}</span>
          <span>{{ result.months }} {{ t('unit.month') }}</span>
        </li>
        <li>
          <span>{{ t('indexedSalaryUsed') }}</span>
          <span>{{ formatAmount(result.indexedSalary) }} {{ t('yuan') }}</span>
        </li>
      </ul>

      <div class="actions" data-html2canvas-ignore="true">
        <button type="button" :disabled="!!exporting" @click="exportJson">
          {{ t('exportJson') }}
        </button>
        <button type="button" :disabled="!!exporting" @click="exportPng">
          {{ exporting === 'png' ? t('exporting') : t('exportPng') }}
        </button>
        <button type="button" :disabled="!!exporting" @click="exportPdf">
          {{ exporting === 'pdf' ? t('exporting') : t('exportPdf') }}
        </button>
      </div>

      <p v-if="exportError" class="error">{{ exportError }}</p>
    </section>

    <p class="disclaimer">{{ t('disclaimer') }}</p>
  </div>
</template>

<script>
import { reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  DEFAULT_INPUTS,
  RETIREMENT_AGE_MAX,
  RETIREMENT_AGE_MIN,
  calculatePension,
  getRegions,
  getVersions,
  validateInputs,
} from '@/composables/usePensionCalculator'

export default {
  name: 'PensionCalculator',
  setup() {
    const { t, te } = useI18n()

    const regions = getRegions()
    const selectedRegion = ref(regions[0] || '')
    const versions = ref(getVersions(selectedRegion.value))
    const selectedVersion = ref(versions.value[0] || '')

    const form = reactive({ ...DEFAULT_INPUTS })

    const ageOptions = Array.from(
      { length: RETIREMENT_AGE_MAX - RETIREMENT_AGE_MIN + 1 },
      (_, index) => RETIREMENT_AGE_MIN + index
    )

    const result = ref(null)
    /** 本次成功计算对应的输入快照 + 结果，导出只读取它，避免与当前表单失配 */
    const lastCalculation = ref(null)
    const errors = ref({})
    const ruleError = ref('')
    const exportError = ref('')
    const exporting = ref('')
    const rootRef = ref(null)

    /** 文案缺失时回落到地区 key，避免下拉框显示成 regions.xxx */
    const regionLabel = (region) => (te(`regions.${region}`) ? t(`regions.${region}`) : region)

    /** 错误码转文案，缺文案时回落到 errors.unknown */
    const messageOf = (code) => {
      const key = code ? `errors.${code}` : 'errors.unknown'
      return te(key) ? t(key) : t('errors.unknown')
    }

    const errorText = (field) => messageOf(errors.value[field])

    const formatAmount = (value) => Number(value).toFixed(2)

    const validate = () => {
      errors.value = validateInputs(form)
      return Object.keys(errors.value).length === 0
    }

    const handleCalculate = () => {
      ruleError.value = ''
      exportError.value = ''
      result.value = null
      lastCalculation.value = null
      if (!validate()) return

      try {
        const calculated = calculatePension({
          ...form,
          selectedRegion: selectedRegion.value,
          selectedVersion: selectedVersion.value,
        })
        result.value = calculated
        lastCalculation.value = { ...buildInputSnapshot(), result: calculated }
      } catch (error) {
        ruleError.value = messageOf(error.code)
      }
    }

    const handleRegionChange = () => {
      versions.value = getVersions(selectedRegion.value)
      selectedVersion.value = versions.value[0] || ''
      result.value = null
      lastCalculation.value = null
      ruleError.value = ''
      exportError.value = ''
    }

    const resetForm = () => {
      Object.assign(form, DEFAULT_INPUTS)
      result.value = null
      lastCalculation.value = null
      errors.value = {}
      ruleError.value = ''
      exportError.value = ''
    }

    // 任一表单字段或规则年份变化后，旧结果不再可信，统一清空等待重新计算
    watch(
      () => [
        form.averageSalary,
        form.indexedSalary,
        form.contributionYears,
        form.personalAccountBalance,
        form.retirementAge,
        form.transitionYears,
        selectedVersion.value,
      ],
      () => {
        if (!result.value && !lastCalculation.value) return
        result.value = null
        lastCalculation.value = null
        exportError.value = ''
      }
    )

    const buildInputSnapshot = () => ({
      region: selectedRegion.value,
      version: selectedVersion.value,
      averageSalary: Number(form.averageSalary),
      indexedSalary: form.indexedSalary === '' ? null : Number(form.indexedSalary),
      contributionYears: Number(form.contributionYears),
      personalAccountBalance: Number(form.personalAccountBalance),
      retirementAge: Number(form.retirementAge),
      transitionYears: Number(form.transitionYears),
    })

    const exportPayload = () => ({
      ...lastCalculation.value,
      result: { ...lastCalculation.value.result },
    })

    const download = (url, filename) => {
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
    }

    const exportJson = () => {
      if (!result.value || !lastCalculation.value || exporting.value) return
      exportError.value = ''
      try {
        const blob = new Blob([JSON.stringify(exportPayload(), null, 2)], {
          type: 'application/json',
        })
        const url = URL.createObjectURL(blob)
        download(url, 'pension-result.json')
        setTimeout(() => URL.revokeObjectURL(url), 0)
      } catch (error) {
        exportError.value = messageOf('exportFailed')
      }
    }

    /** PNG / PDF 共用：截图当前卡片，导出按钮本身不参与截图 */
    const capture = async () => {
      if (!rootRef.value) throw new Error('root element missing')
      // 按需加载，避免首屏把 html2canvas 打进来；chunk 名固定，便于在 dist 里辨认
      const { default: html2canvas } = await import(
        /* webpackChunkName: "export-image" */ 'html2canvas'
      )
      return html2canvas(rootRef.value)
    }

    const exportPng = async () => {
      if (!result.value || !lastCalculation.value || exporting.value) return
      exporting.value = 'png'
      exportError.value = ''
      try {
        const canvas = await capture()
        download(canvas.toDataURL('image/png'), 'pension-result.png')
      } catch (error) {
        exportError.value = messageOf('exportFailed')
      } finally {
        exporting.value = ''
      }
    }

    const exportPdf = async () => {
      if (!result.value || !lastCalculation.value || exporting.value) return
      exporting.value = 'pdf'
      exportError.value = ''
      try {
        const canvas = await capture()
        const { jsPDF } = await import(/* webpackChunkName: "export-pdf" */ 'jspdf')
        const imageData = canvas.toDataURL('image/png')
        const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' })
        const pageWidth = pdf.internal.pageSize.getWidth()
        const pageHeight = pdf.internal.pageSize.getHeight()
        const margin = 40
        const ratio = Math.min(
          (pageWidth - margin * 2) / canvas.width,
          (pageHeight - margin * 2) / canvas.height
        )
        pdf.addImage(imageData, 'PNG', margin, margin, canvas.width * ratio, canvas.height * ratio)
        pdf.save('pension-result.pdf')
      } catch (error) {
        exportError.value = messageOf('exportFailed')
      } finally {
        exporting.value = ''
      }
    }

    return {
      t,
      regions,
      versions,
      selectedRegion,
      selectedVersion,
      form,
      ageOptions,
      result,
      errors,
      ruleError,
      exportError,
      exporting,
      rootRef,
      regionLabel,
      errorText,
      formatAmount,
      handleCalculate,
      handleRegionChange,
      resetForm,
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

header h1 {
  margin-bottom: 0.25rem;
}

.description {
  color: #666;
  margin-top: 0;
}

.guide {
  font-size: 0.875rem;
  color: #666;
  background: #f0f4ff;
  border-left: 3px solid #4a6cf7;
  padding: 0.5rem 0.75rem;
  margin-bottom: 1.25rem;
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

input,
select {
  padding: 0.5rem;
  border: 1px solid #ccc;
  border-radius: 4px;
  font-size: 0.95rem;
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

button.primary {
  background: #4a6cf7;
  color: #fff;
}

button:disabled {
  border-color: #c7c7c7;
  color: #9a9a9a;
  cursor: not-allowed;
}

.result {
  margin-top: 2rem;
  border-top: 1px solid #e0e0e0;
  padding-top: 1.25rem;
}

.result .total {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  font-size: 1.05rem;
  margin: 0.5rem 0 1rem;
}

.result .total strong {
  font-size: 1.5rem;
  color: #d93025;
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

.disclaimer {
  margin: 1.5rem 0 0;
  padding-top: 0.75rem;
  border-top: 1px solid #e0e0e0;
  color: #666;
  font-size: 0.8rem;
  line-height: 1.5;
}
</style>
