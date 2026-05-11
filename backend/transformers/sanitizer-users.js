const sanitizerUsers = (users) => {
    const newUsers = []
    users.forEach((user, index) => newUsers.push({ id: String(user._id), name: user.name }))
    return newUsers
}

module.exports = { sanitizerUsers }