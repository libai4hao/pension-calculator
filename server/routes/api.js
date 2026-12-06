const express = require('express')
const mongoose = require('mongoose')
const UserLog = require('../models/userLog')

const router = express.Router()

const MAX_REGION_LENGTH = 32

/**
 * 只收 region 一个字段；ip 一律取请求来源，避免客户端伪造。
 * 返回 { value } 或 { error }。
 */
const parseLogInput = (body) => {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'invalid_body' }
  }

  const region = typeof body.region === 'string' ? body.region.trim() : ''
  if (!region || region.length > MAX_REGION_LENGTH) {
    return { error: 'invalid_region' }
  }

  return { value: { region } }
}

router.post('/log', async (req, res) => {
  const parsed = parseLogInput(req.body)
  if (parsed.error) {
    return res.status(400).json({ error: parsed.error })
  }

  // 未连上数据库时立刻失败，不让 mongoose 缓冲到超时
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({ error: 'storage_unavailable' })
  }

  try {
    const log = await UserLog.create({ ...parsed.value, ip: req.ip })
    res.status(201).json({
      id: log.id,
      ip: log.ip,
      region: log.region,
      accessTime: log.accessTime,
    })
  } catch (error) {
    console.error(`写入访问日志失败: ${error.message}`)
    res.status(500).json({ error: 'storage_error' })
  }
})

module.exports = router
