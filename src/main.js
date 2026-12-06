import { createApp } from 'vue'
import App from './App.vue'
import { createI18n } from 'vue-i18n'
import en from './locales/en.json'
import zh from './locales/zh.json'

// 默认中文，浏览器语言为英文时切到英文
const browserLocale = (navigator.language || 'zh').toLowerCase().startsWith('en') ? 'en' : 'zh'

const i18n = createI18n({
  legacy: false,
  globalInjection: true,
  locale: browserLocale,
  fallbackLocale: 'zh',
  messages: { en, zh },
})

createApp(App).use(i18n).mount('#app')
