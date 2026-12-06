const express = require('express')
const router = express.Router()
const UserLog = require('../models/userLog')

router.post('/log', async (req, res) => {
  try {
    const log = new UserLog(req.body)
    await log.save()
    res.status(201).send(log)
  } catch (error) {
    res.status(400).send(error)
  }
})

module.exports = router
