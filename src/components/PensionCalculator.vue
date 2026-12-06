<template>
  <div class="pension-calculator">
    <header>
      <h1>{{ t('title') }}</h1>
      <p class="description">{{ t('description') }}</p>
    </header>

    <form @submit.prevent="handleCalculate">
      <p class="guide">{{ t('guide') }}</p>

      <div class="form-row">
        <div class="form-group">
          <label for="region">{{ t('region') }}</label>
          <select id="region" v-model="selectedRegion" @change="handleRegionChange">
            <option v-for="region in regions" :key="region" :value="region">
              {{ t(`regions.${region}`) }}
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
            v-model.number="averageSalary"
            type="number"
            min="0"
            step="100"
          />
          <span v-if="errors.averageSalary" class="error">{{ errors.averageSalary }}</span>
        </div>

        <div class="form-group">
          <label for="indexedSalary">{{ t('indexedSalary') }}</label>
          <input
            id="indexedSalary"
            v-model.number="indexedSalary"
            type="number"
            min="0"
            step="100"
            :placeholder="t('indexedSalaryPlaceholder')"
          />
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label for="contributionYears">{{ t('workYears') }}</label>
          <input
            id="contributionYears"
            v-model.number="contributionYears"
            type="number"
            min="0"
            step="1"
          />
          <span v-if="errors.contributionYears" class="error">{{ errors.contributionYears }}</span>
        </div>

        <div class="form-group">
          <label for="personalAccountBalance">{{ t('accountBalance') }}</label>
          <input
            id="personalAccountBalance"
            v-model.number="personalAccountBalance"
            type="number"
            min="0"
            step="1000"
          />
          <span v-if="errors.personalAccountBalance" class="error">
            {{ errors.personalAccountBalance }}
          </span>
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label for="retirementAge">{{ t('retirementAge') }}</label>
          <select id="retirementAge" v-model.number="retirementAge">
            <option v-for="age in ageOptions" :key="age" :value="age">
              {{ age }} {{ t('unit.age') }}
            </option>
          </select>
          <span v-if="errors.retirementAge" class="error">{{ errors.retirementAge }}</span>
        </div>

        <div class="form-group">
          <label for="transitionYears">{{ t('transitionYears') }}</label>
          <input
            id="transitionYears"
            v-model.number="transitionYears"
            type="number"
            min="0"
            step="1"
          />
          <span v-if="errors.transitionYears" class="error">{{ errors.transitionYears }}</span>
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
        <strong>{{ result.total.toFixed(2) }} {{ t('yuan') }}</strong>
      </p>

      <ul class="breakdown">
        <li>
          <span>{{ t('basePension') }}</span>
          <span>{{ result.basePension.toFixed(2) }} {{ t('yuan') }}</span>
        </li>
        <li>
          <span>{{ t('personalPension') }}</span>
          <span>{{ result.personalPension.toFixed(2) }} {{ t('yuan') }}</span>
        </li>
        <li>
          <span>{{ t('transitionPension') }}</span>
          <span>{{ result.transitionPension.toFixed(2) }} {{ t('yuan') }}</span>
        </li>
        <li>
          <span>{{ t('monthsUsed') }}</span>
          <span>{{ result.months }} {{ t('unit.month') }}</span>
        </li>
        <li>
          <span>{{ t('indexedSalaryUsed') }}</span>
          <span>{{ result.indexedSalary.toFixed(2) }} {{ t('yuan') }}</span>
        </li>
      </ul>

      <div class="actions">
        <button type="button" @click="exportJson">{{ t('exportJson') }}</button>
        <button type="button" @click="exportPng">{{ t('exportPng') }}</button>
        <button type="button" @click="exportPdf">{{ t('exportPdf') }}</button>
      </div>
    </section>
  </div>
</template>

<script>
import { ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { calculatePension, getRegions, getVersions } from '@/composables/usePensionCalculator'

const AGE_MIN = 40
const AGE_MAX = 70

export default {
  name: 'PensionCalculator',
  setup() {
    const { t } = useI18n()

    const regions = ref(getRegions())
    const selectedRegion = ref(regions.value[0] || 'shanghai')
    const versions = ref(getVersions(selectedRegion.value))
    const selectedVersion = ref(versions.value[0] || '2023')

    const averageSalary = ref(8000)
    const indexedSalary = ref('')
    const contributionYears = ref(30)
    const personalAccountBalance = ref(120000)
    const retirementAge = ref(60)
    const transitionYears = ref(0)

    const ageOptions = Array.from({ length: AGE_MAX - AGE_MIN + 1 }, (_, index) => AGE_MIN + index)

    const result = ref(null)
    const errors = ref({})
    const ruleError = ref('')

    const validate = () => {
      errors.value = {}

      if (!(Number(averageSalary.value) > 0)) {
        errors.value.averageSalary = t('errors.averageSalary')
      }
      if (Number(contributionYears.value) < 0) {
        errors.value.contributionYears = t('errors.contributionYears')
      }
      if (Number(personalAccountBalance.value) < 0) {
        errors.value.personalAccountBalance = t('errors.personalAccountBalance')
      }
      if (Number(transitionYears.value) < 0) {
        errors.value.transitionYears = t('errors.transitionYears')
      }
      if (retirementAge.value < AGE_MIN || retirementAge.value > AGE_MAX) {
        errors.value.retirementAge = t('errors.retirementAge')
      }

      return Object.keys(errors.value).length === 0
    }

    const handleCalculate = () => {
      ruleError.value = ''
      result.value = null
      if (!validate()) return

      try {
        result.value = calculatePension({
          averageSalary: averageSalary.value,
          indexedSalary: indexedSalary.value,
          contributionYears: contributionYears.value,
          personalAccountBalance: personalAccountBalance.value,
          retirementAge: retirementAge.value,
          transitionYears: transitionYears.value,
          selectedRegion: selectedRegion.value,
          selectedVersion: selectedVersion.value,
        })
      } catch (error) {
        ruleError.value = error.message
      }
    }

    const handleRegionChange = () => {
      versions.value = getVersions(selectedRegion.value)
      selectedVersion.value = versions.value[0]
      result.value = null
    }

    const resetForm = () => {
      averageSalary.value = 8000
      indexedSalary.value = ''
      contributionYears.value = 30
      personalAccountBalance.value = 120000
      retirementAge.value = 60
      transitionYears.value = 0
      result.value = null
      errors.value = {}
      ruleError.value = ''
    }

    const exportPayload = () => ({
      region: selectedRegion.value,
      version: selectedVersion.value,
      averageSalary: Number(averageSalary.value),
      indexedSalary: indexedSalary.value === '' ? null : Number(indexedSalary.value),
      contributionYears: Number(contributionYears.value),
      personalAccountBalance: Number(personalAccountBalance.value),
      retirementAge: Number(retirementAge.value),
      transitionYears: Number(transitionYears.value),
      result: result.value,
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
      if (!result.value) return
      const blob = new Blob([JSON.stringify(exportPayload(), null, 2)], {
        type: 'application/json',
      })
      const url = URL.createObjectURL(blob)
      download(url, 'pension-result.json')
      URL.revokeObjectURL(url)
    }

    const exportPng = async () => {
      if (!result.value) return
      const target = document.querySelector('.pension-calculator')
      if (!target) return
      // 按需加载，避免首屏把 html2canvas 打进来
      const { default: html2canvas } = await import('html2canvas')
      const canvas = await html2canvas(target)
      download(canvas.toDataURL('image/png'), 'pension-result.png')
    }

    const exportPdf = async () => {
      if (!result.value) return
      const target = document.querySelector('.pension-calculator')
      if (!target) return
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import('html2canvas'),
        import('jspdf'),
      ])
      const canvas = await html2canvas(target)
      const imageData = canvas.toDataURL('image/png')
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' })
      const pageWidth = pdf.internal.pageSize.getWidth()
      const pageHeight = pdf.internal.pageSize.getHeight()
      const margin = 40
      const ratio = Math.min(
        (pageWidth - margin * 2) / canvas.width,
        (pageHeight - margin * 2) / canvas.height
      )
      const width = canvas.width * ratio
      const height = canvas.height * ratio
      pdf.addImage(imageData, 'PNG', margin, margin, width, height)
      pdf.save('pension-result.pdf')
    }

    const isValid = computed(() => Object.keys(errors.value).length === 0)

    return {
      t,
      regions,
      versions,
      selectedRegion,
      selectedVersion,
      ageOptions,
      averageSalary,
      indexedSalary,
      contributionYears,
      personalAccountBalance,
      retirementAge,
      transitionYears,
      result,
      errors,
      ruleError,
      isValid,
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
</style>
