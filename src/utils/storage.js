export const readStorage = (key) => {
  try {
    return typeof window === 'undefined' ? null : window.localStorage.getItem(key)
  } catch (error) {
    return null
  }
}

export const writeStorage = (key, value) => {
  try {
    if (typeof window !== 'undefined') window.localStorage.setItem(key, value)
  } catch (error) {
    // 无痕模式或存储被禁用时静默降级为仅当前页面有效
  }
}
