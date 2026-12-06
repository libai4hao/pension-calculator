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
})
