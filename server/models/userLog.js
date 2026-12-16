const mongoose = require('mongoose')

const userLogSchema = new mongoose.Schema({
  ip: String,
  region: String,
  accessTime: { type: Date, default: Date.now },
})

module.exports = mongoose.models.UserLog || mongoose.model('UserLog', userLogSchema)
