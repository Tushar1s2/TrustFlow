const express = require("express");
const router = express.Router({ mergeParams: true });
const User = require("../models/user");
const passport = require("passport");
const bcrypt = require("bcryptjs");
const wrapAsync = require("../utils/wrapAsync");
const { validateUser, validatePassword, validatePin } = require("../middleware");
const rateLimit = require("express-rate-limit");
const { logAction } = require("../services/auditLog");

const loginLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    max: 5,

    handler: (req, res) => {
        req.flash(
            "error",
            "Too many login attempts. Try again after 5 minutes."
        );

        res.redirect("/login");
    }
});
const registerLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 5,
    handler: (req, res) => {
        req.flash("error", "Too many registration attempt. Try again after 5 minutes");
    }
});


//Signup Page
router.get("/signup", (req, res) => {
    let currPage = "signup";
    res.render("users/signup.ejs", { currPage });
});
router.post("/signup", registerLimiter, validateUser, wrapAsync(async (req, res) => {
    const {
        name,
        email,
        phoneNumber,
        dob
    } = req.body.User;
    const pin = req.body.pin;
    if (pin.length !== 4) {
        return res.redirect('/signup')
    }
    const address = req.body.User.address;
    let userData = new User({
        name,
        email,
        phoneNumber,
        dob,
        address,
        accountNumber: "TF" + Date.now()
    })
    let registeredUser = await User.register(userData, pin);
    req.login(registeredUser, (err) => {
        if (err) return res.redirect("/signup");
        let name = registeredUser.name;
        req.session.name = name;
        res.redirect(`/signup/password`);
    });
}));
router.get("/signup/password", (req, res) => {
    let currPage = "signup";
    res.render("users/signup-password.ejs", { currPage });
});
router.post("/signup/password", validatePassword, wrapAsync(async (req, res) => {
    let password = req.body.User.password;
    let confirmPassword = req.body.confirmPassword;
    if (password !== confirmPassword) {
        return res.redirect("/signup/password");
    }
    const hashedPassword = await bcrypt.hash(password, 10);
    await User.findByIdAndUpdate(req.user._id, { password: hashedPassword });
    await logAction(req, "LOGIN_SUCCESS", {});
    req.flash("success", `Welcome to TrustFlow, ${req.session.name}`);
    res.redirect("/dashboard");
}));

// Login Page
router.get("/login", (req, res) => {
    let currPage = "login";
    res.render("users/login.ejs", { currPage });
});
router.get("/login", (req, res) => {
    let currPage = "login";
    res.render("users/login.ejs", { currPage });
});
router.post(
    "/login", loginLimiter,
    (req, res, next) => {
        console.log("BODY:", req.body);
        next();
    },
    passport.authenticate("local", {
        failureRedirect: "/login",
        failureFlash: true
    }),
    async (req, res) => {
        const lockStatus = await isAccountLocked(req.user);
        if (lockStatus.locked) {
            req.flash("error", lockStatus.message);
            return res.redirect("/transfer-money");
        }
        await logAction(req, "LOGIN_SUCCESS", {});
        req.flash(
            "success",
            `Welcome back to TrustFlow, ${req.user.name}`
        );
        res.redirect("/dashboard");
    }
);
// Google login

router.get("/auth/google", passport.authenticate('google', { scope: ['profile', 'email'] }));
router.get("/auth/google/callback",
    passport.authenticate('google', {
        failureRedirect: '/login'
    }),
    async (req, res) => {
        res.locals.username = req.user.name;
        if (!req.user.pin) {
            return res.redirect("/signup/pin")
        }
        await logAction(req, "LOGIN_SUCCESS", {});
        req.flash("success", `Welcome back to TrustFlow, ${req.user.name}`);
        res.redirect('/dashboard')
    }
)

// GET /signup/pin
router.get("/signup/pin", (req, res) => {
    let currPage = "login";
    res.render("users/signup-pin.ejs", { currPage });
});

// POST /signup/pin
router.post("/signup/pin", wrapAsync(async (req, res) => {

    const { pin, confirmPin } = req.body;
    const address = req.body.User.address;
    const phoneNumber = req.body.User.phoneNumber;
    const dob = req.body.User.dob;
    
    // Check pins match
    if (pin !== confirmPin) {
        req.flash(
            "error",
            "PIN and Confirm PIN do not match."
        );

        return res.redirect("/signup/pin");
    }
    // Check PIN is exactly 4 digits
    if (pin.length !== 4) {
        req.flash(
            "error",
            "PIN should be exactly 4 digits."
        );
        return res.redirect("/signup/pin");
    }
    const hashedPin =
        await bcrypt.hash(pin, 10);
    await User.findByIdAndUpdate(
        req.user._id,
        {
            pin: hashedPin,
            address,
            phoneNumber,
            dob
        }
    );

    req.flash(
        "success",
        `Welcome to TrustFlow, ${req.user.name}`
    );
    res.redirect("/dashboard");

}
));

// Logout
router.get("/logout", async (req, res) => {
    await logAction(req, "LOGOUT", {});
    req.logOut((err) => {
        if (err) {
            req.flash("error", "Something went wrong");
            return res.redirect("/dashboard");
        }
        req.flash("success", "You are logged out");
        res.redirect("/");
    });
});



module.exports = router;
