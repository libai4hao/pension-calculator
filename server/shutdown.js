/**
 * 优雅退出：先停止接收新连接，再关闭数据库，最后退出进程。
 * Mongoose 8 已移除 connection.close 的回调重载，这里统一使用 Promise 形式。
 */
const shutdown = ({ server, connection, exit = process.exit, logError = console.error }) =>
  new Promise((resolve) => {
    server.close(async (closeError) => {
      try {
        if (closeError) throw closeError
        if (connection && typeof connection.close === 'function' && connection.readyState !== 0) {
          await connection.close(false)
        }
      } catch (error) {
        logError(`关闭服务失败: ${error.message}`)
      } finally {
        exit(0)
        resolve()
      }
    })
  })

module.exports = shutdown
