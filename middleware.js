const User = require("./models/user");
const Recipients=require("./models/recipients");
const Pending=require("./models/pending");
const expressError = require("./utils/expressError");
const { userSchema, pendingSchema, recipientSchema, passwordSchema, pinSchema} = require("./schema");

module.exports.isLoggedIn = (req, res, next) => {
    if (!req.isAuthenticated()) {
        req.flash("error", "You must be logged in");
        return res.redirect("/login");
    }
    next();
};
module.exports.isPin = async (req, res, next) => {
    if (!req.user.pin) {
        req.flash("error", "You must have PIN");
        return res.redirect("/signup/pin");
    }
    next();
}

module.exports.validateRecipient = (req, res, next) => {
    let { error } = recipientSchema.validate(req.body.Recipients);
    if (error) {
        throw new expressError(400, error.details[0].message);
    }
    else {
        next();
    }
}
module.exports.validatePending = (req, res, next) => {
    let { error } = pendingSchema.validate(req.body.Pending);
    if (error) {
        throw new expressError(400, error.details[0].message);
    }
    else {
        next();
    }
}
module.exports.validateUser = (req, res, next) => {
    let dataToValidate = { ...req.body.User, pin: req.body.pin };
    let { error } = registerSchema.validate(dataToValidate);
    if (error) {
        throw new expressError(400, error.details[0].message);
    } else {
        next();
    }
}
module.exports.validatePassword = (req, res, next) => {
    let { error } = passwordSchema.validate(req.body.User);
    if (error) {
        throw new expressError(400, error.details[0].message);
    } else {
        next();
    }
}
module.exports.validatePin = (req, res, next) => {
    let { error } = pinSchema.validate(req.body);
    if (error) {
        throw new expressError(400, error.details[0].message);
    } else {
        next();
    }
}

