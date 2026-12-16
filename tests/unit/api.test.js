/**
 * @jest-environment node
 */
const request = require('supertest')
const mongoose = require('mongoose')
const createApp = require('../../server/app')
const UserLog = require('../../server/models/userLog')

const app = createApp()

/** 临时把 mongoose 连接标记为已连接，用例结束后恢复为未连接 */
const withMongoConnected = async (fn) => {
  Object.defineProperty(mongoose.connection, 'readyState', { value: 1, configurable: true })
  try {
    await fn()
  } finally {
    delete mongoose.connection.readyState
  }
}

describe('访问日志服务', () => {
  test('GET /health 返回状态与 Mongo 连接标记', async () => {
    const res = await request(app).get('/health')

    expect(res.status).toBe(200)
    expect(res.body.status).toBe('ok')
    expect(typeof res.body.mongo).toBe('boolean')
    expect(typeof res.body.uptime).toBe('number')
  })

  test('缺少 region 返回 400 invalid_region', async () => {
    const res = await request(app).post('/api/log').send({})

    expect(res.status).toBe(400)
    expect(res.body).toEqual({ error: 'invalid_region' })
  })

  test('region 超长返回 400 invalid_region', async () => {
    const res = await request(app)
      .post('/api/log')
      .send({ region: 'x'.repeat(33) })

    expect(res.status).toBe(400)
    expect(res.body.error).toBe('invalid_region')
  })

  test('非字符串 region 返回 400', async () => {
    const res = await request(app)
      .post('/api/log')
      .send({ region: { name: 'shanghai' } })

    expect(res.status).toBe(400)
    expect(res.body.error).toBe('invalid_region')
  })

  test('请求体为 JSON 数组时返回 400 invalid_body', async () => {
    const res = await request(app).post('/api/log').send([])
    expect(res.status).toBe(400)
    expect(res.body).toEqual({ error: 'invalid_body' })
  })

  test('Mongo 已连接时写入日志返回 201，region 去空白且忽略客户端传入的 ip', async () => {
    await withMongoConnected(async () => {
      const accessTime = new Date('2026-12-16T00:00:00.000Z')
      const createSpy = jest.spyOn(UserLog, 'create').mockResolvedValue({
        id: 'log-1',
        ip: '127.0.0.1',
        region: 'shanghai',
        accessTime,
      })

      try {
        const res = await request(app)
          .post('/api/log')
          .send({ region: ' shanghai ', ip: '1.2.3.4' })

        expect(res.status).toBe(201)
        expect(res.body).toEqual({
          id: 'log-1',
          ip: '127.0.0.1',
          region: 'shanghai',
          accessTime: accessTime.toISOString(),
        })
        expect(createSpy).toHaveBeenCalledWith({ region: 'shanghai', ip: expect.any(String) })
        expect(createSpy.mock.calls[0][0].ip).not.toBe('1.2.3.4')
      } finally {
        createSpy.mockRestore()
      }
    })
  })

  test('Mongo 写入失败时返回 500 storage_error', async () => {
    await withMongoConnected(async () => {
      const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {})
      const createSpy = jest.spyOn(UserLog, 'create').mockRejectedValue(new Error('boom'))

      try {
        const res = await request(app).post('/api/log').send({ region: 'shanghai' })

        expect(res.status).toBe(500)
        expect(res.body).toEqual({ error: 'storage_error' })
      } finally {
        createSpy.mockRestore()
        errorSpy.mockRestore()
      }
    })
  })

  test('默认不发送 CORS 允许头', async () => {
    const res = await request(app).get('/health').set('Origin', 'https://example.com')

    expect(res.status).toBe(200)
    expect(res.headers['access-control-allow-origin']).toBeUndefined()
  })

  test('Mongo 未连接时返回 503 而不是挂起', async () => {
    const res = await request(app).post('/api/log').send({ region: 'shanghai' })

    expect(res.status).toBe(503)
    expect(res.body).toEqual({ error: 'storage_unavailable' })
  })

  test('请求体不是合法 JSON 时返回 400 invalid_request', async () => {
    const res = await request(app)
      .post('/api/log')
      .set('Content-Type', 'application/json')
      .send('{"region": ')

    expect(res.status).toBe(400)
    expect(res.body).toEqual({ error: 'invalid_request' })
  })

  test('请求体超过 16kb 返回 413 invalid_request', async () => {
    const res = await request(app)
      .post('/api/log')
      .send({ region: 'x'.repeat(20 * 1024) })

    expect(res.status).toBe(413)
    expect(res.body).toEqual({ error: 'invalid_request' })
  })

  test('未知路由返回 JSON 404', async () => {
    const res = await request(app).get('/nope')

    expect(res.status).toBe(404)
    expect(res.body).toEqual({ error: 'not_found' })
  })
})
