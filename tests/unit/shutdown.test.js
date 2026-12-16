/**
 * @vitest-environment node
 */
import shutdown from '../../server/shutdown'

describe('服务优雅退出', () => {
  test('先关闭服务器，再以 Promise 方式关闭 Mongoose 连接并退出', async () => {
    const server = { close: vi.fn((callback) => callback()) }
    const connection = { readyState: 1, close: vi.fn().mockResolvedValue(undefined) }
    const exit = vi.fn()
    const logError = vi.fn()

    await shutdown({ server, connection, exit, logError })

    expect(server.close).toHaveBeenCalledTimes(1)
    expect(connection.close).toHaveBeenCalledWith(false)
    expect(exit).toHaveBeenCalledWith(0)
    expect(logError).not.toHaveBeenCalled()
  })

  test('数据库未连接时跳过 close 并正常退出', async () => {
    const server = { close: vi.fn((callback) => callback()) }
    const connection = { readyState: 0, close: vi.fn() }
    const exit = vi.fn()

    await shutdown({ server, connection, exit, logError: vi.fn() })

    expect(connection.close).not.toHaveBeenCalled()
    expect(exit).toHaveBeenCalledWith(0)
  })

  test('关闭数据库失败时记录错误并退出，不产生未处理拒绝', async () => {
    const server = { close: vi.fn((callback) => callback()) }
    const connection = {
      readyState: 1,
      close: vi.fn().mockRejectedValue(new Error('boom')),
    }
    const exit = vi.fn()
    const logError = vi.fn()

    await shutdown({ server, connection, exit, logError })

    expect(logError).toHaveBeenCalledWith('关闭服务失败: boom')
    expect(exit).toHaveBeenCalledWith(0)
  })
})
