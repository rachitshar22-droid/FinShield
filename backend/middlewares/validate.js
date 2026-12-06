module.exports = (schema) => (req, res, next) => {
    const r = schema.safeParse(req.body)
    if (!r.success) {
        return res.status(400).json({
            error: 'Invalip input',
            details: r.error.issues.map(i => i.message)
        })
    }
    req.body = r.data
    next()

}
