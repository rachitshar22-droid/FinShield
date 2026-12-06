const jwt=require('jsonwebtoken')
module.exports=(roles)=>(req,res,next)=>{
    try{

        const token=req.cookies.token
        if(!token) return res.status(401).json({error:'Login required'})

        const user=jwt.verify(req.cookies.token,process.env.JWT_SECRET)
        if(!roles.includes(user.role)) return res.status(403).json({error:'Forbidden'})
            req.user=user
        next()
    }catch(e){
        console.log('AUTH ERROR:',e.message)
        res.status(401).json({error:'Login Required'})
    }
}