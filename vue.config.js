const { defineConfig } = require('@vue/cli-service')

module.exports = defineConfig({
  transpileDependencies: true,
  pages: {
    index: {
      entry: 'src/main.js',
      template: 'public/index.html',
      title: '养老金计算器',
    },
  },
  devServer: {
    host: 'localhost',
    port: 9081,
  },
  configureWebpack: {
    // 导出依赖（jspdf 约 350 KB、html2canvas 约 200 KB）只在点击导出时按需加载，
    // 首屏（chunk-vendors + index + CSS）约 206 KiB、不加载它们，所以按单文件放宽上限，
    // 避免每次构建都报无意义告警。
    // 若哪天入口包真的变大，maxEntrypointSize 仍会触发提醒。
    performance: {
      maxAssetSize: 400 * 1024,
    },
  },
})
