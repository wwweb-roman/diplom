module.exports = function(roles) {
    return (req, res, next) => {

        if (!roles.includes(Number(req.user.role))) {
            res.status(403).send({ error: "Access denied", data: null })
            return
        }

        next()
    }
}