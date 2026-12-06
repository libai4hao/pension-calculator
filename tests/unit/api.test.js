/**
 * @jest-environment node
 */
const request = require('supertest')
const createApp = require('../../server/app')

const app = createApp()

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
