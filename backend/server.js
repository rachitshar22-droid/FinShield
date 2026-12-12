require('dotenv').config()
const express = require('express')
const cookieParser = require('cookie-parser')
const { globalLimiter } = require('./middlewares/rateLimiter')

const authRoutes = require('./routes/auth.routes')
const billRoutes = require('./routes/bill.routes')
const walletRoutes = require('./routes/wallet.routes')
const signupRoutes=require('./routes/signup.routes')
const inviteRoutes=require('./routes/invite.routes')
const {cleanupOldPendingSignups}=require('./models/signup.model')

const app = express()

app.use(cookieParser())
app.use(express.json({ limit: '10kb' }))
app.use(globalLimiter)
app.use('/audit',require('./routes/audit.routes'))

app.use('/auth/signup',signupRoutes)
app.use('/invites',inviteRoutes)

setInterval(()=>{
    cleanupOldPendingSignups.catch(console.error)
},60*60*1000)
app.use('/auth', authRoutes)
app.use('/bills', billRoutes)
app.use('/wallet', walletRoutes)

const PORT = process.env.PORT || 3000
app.listen(PORT, () => { console.log(`Running on ${PORT}`)
    require('./models/audit.model').startWatchdog()
})
