const express = require('express')
const cors = require('cors')
const mongoose = require('mongoose')
const apiRoutes = require('./routes/api')

/**
 * 组装 Express 应用。与启动流程分开，便于用 supertest 直接测接口。
 */
const createApp = () => {
  const app = express()

  app.disable('x-powered-by')
  // 默认不发送 CORS 允许头；需要跨域时通过 CORS_ORIGIN 指定唯一允许的来源
  const corsOrigin = process.env.CORS_ORIGIN
  app.use(cors(corsOrigin ? { origin: corsOrigin } : { origin: false }))
  app.use(express.json({ limit: '16kb' }))

  app.get('/health', (req, res) => {
    res.json({
      status: 'ok',
      mongo: mongoose.connection.readyState === 1,
      uptime: Math.round(process.uptime()),
    })
  })

  app.use('/api', apiRoutes)

  // 未知路由统一返回 JSON，避免落到 Express 默认的 HTML 错误页
  app.use((req, res) => {
    res.status(404).json({ error: 'not_found' })
  })

  // 兜底错误处理：请求体不是合法 JSON、超过大小限制等
  // eslint-disable-next-line no-unused-vars
  app.use((error, req, res, next) => {
    const status = error.status && error.status >= 400 ? error.status : 500
    res.status(status).json({ error: status === 500 ? 'internal_error' : 'invalid_request' })
  })

  return app
}

module.exports = createApp
