const User = require("../models/user");

async function isAccountLocked(user) {
    if (
        user.lockUntil &&
        user.lockUntil > Date.now()
    ) {
        const remainingMs =
            user.lockUntil - Date.now();
        const minutes = Math.floor(
            remainingMs / (1000 * 60)
        );
        const seconds = Math.floor(
            (remainingMs % (1000 * 60)) / 1000
        );
        return {
            locked: true,
            message:
                `Too many incorrect PIN attempts. ` +
                `Try again after ${minutes} minute(s) ${seconds} second(s).`
        };
    }

    // Lock expired
    if (
        user.lockUntil &&
        user.lockUntil <= Date.now()
    ) {
        user.failedPinAttempts = 0;
        user.lockUntil = null;

        await user.save();
    }
    return {
        locked: false
    };
}
async function handleFailedPin(user) {

    user.failedPinAttempts += 1;

    if (user.failedPinAttempts >= 3) {

        user.lockUntil =
            Date.now() + 5 * 60 * 1000;
    }

    await user.save();
}
async function resetFailedPinAttempts(user) {

    user.failedPinAttempts = 0;

    user.lockUntil = null;

    await user.save();
}
module.exports = { isAccountLocked,handleFailedPin,resetFailedPinAttempts};