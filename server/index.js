const path = require('path')

// .env 固定在仓库根目录，不随启动目录漂移
require('dotenv').config({ path: path.join(__dirname, '..', '.env') })

const mongoose = require('mongoose')
const createApp = require('./app')
const shutdown = require('./shutdown')

const port = Number(process.env.PORT) || 3000
// 默认只监听本机回环地址；需要外部访问时显式设置 HOST 并自行加鉴权/限流
const host = process.env.HOST || '127.0.0.1'
const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/pension_calculator'

// MongoDB 不可用时不阻塞服务启动，日志接口直接返回 503
mongoose.set('strictQuery', false)
mongoose
  .connect(mongoUri, { serverSelectionTimeoutMS: 3000 })
  .then(() => console.log(`MongoDB connected: ${mongoUri}`))
  .catch((error) => {
    console.warn(`MongoDB 连接失败，日志接口将返回 503: ${error.message}`)
  })

const app = createApp()
const server = app.listen(port, host, () => {
  console.log(`Server is running on http://${host}:${port}`)
})

const handleShutdown = () => {
  shutdown({ server, connection: mongoose.connection })
}

process.on('SIGINT', handleShutdown)
process.on('SIGTERM', handleShutdown)
