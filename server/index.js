require('dotenv').config()

const express = require('express')
const mongoose = require('mongoose')
const bodyParser = require('body-parser')
const cors = require('cors')
const apiRoutes = require('./routes/api')

const app = express()
const port = Number(process.env.PORT) || 3000
const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/pension_calculator'

// MongoDB 不可用时不阻塞服务启动，只是日志接口会返回失败
mongoose.set('strictQuery', false)
mongoose
  .connect(mongoUri, { serverSelectionTimeoutMS: 3000 })
  .then(() => console.log(`MongoDB connected: ${mongoUri}`))
  .catch((error) => {
    console.warn(`MongoDB 连接失败，日志接口将不可用: ${error.message}`)
  })

app.use(cors())
app.use(bodyParser.json())
app.use('/api', apiRoutes)

app.get('/health', (req, res) => {
  res.json({ status: 'ok', mongo: mongoose.connection.readyState === 1 })
})

app.listen(port, () => {
  console.log(`Server is running on http://localhost:${port}`)
})
