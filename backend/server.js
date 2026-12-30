require('dotenv').config()
const express = require('express')
const cookieParser = require('cookie-parser')
const { globalLimiter } = require('./middlewares/rateLimiter')

const paymentRoutes=require('./routes/payment.routes')
const {webhook:paymentWebhook}=require('./controllers/payment.controller')
const authRoutes = require('./routes/auth.routes')
const billRoutes = require('./routes/bill.routes')
const walletRoutes = require('./routes/wallet.routes')
const signupRoutes=require('./routes/signup.routes')
const inviteRoutes=require('./routes/invite.routes')
const {cleanupOldPendingSignups}=require('./models/signup.model')
const forgotRoutes=require('./routes/forgot.routes')

const app = express()

app.post(
  '/payments/webhook',
  express.raw({ type: 'application/json', limit: '100kb' }),
  paymentWebhook
);

app.use(cookieParser())
app.use(express.json({ limit: '10kb' }))
app.use(globalLimiter)
app.use('/audit',require('./routes/audit.routes'))

app.use('/auth/signup',signupRoutes)
app.use('/invites',inviteRoutes)
app.use('/auth/forgot',forgotRoutes)

setInterval(()=>{
    cleanupOldPendingSignups().catch(console.error)
},60*60*1000)
app.use('/auth', authRoutes)
app.use('/bills', billRoutes)
app.use('/wallet', walletRoutes)
app.use('/payments',paymentRoutes)

const PORT = process.env.PORT || 3000
app.listen(PORT, () => { console.log(`Running on ${PORT}`)
    require('./models/audit.model').startWatchdog()
})
