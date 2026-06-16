require('dotenv').config();

const express = require("express");
const app = express();
const mongoose = require("mongoose");
const mongo_URL = process.env.MONGO_URL;
const User = require("./models/user");
const passport = require("passport");
const path = require("path");
const ejsMate = require("ejs-mate");
const session = require("express-session");
const userRoute = require("./routes/user");
const bcrypt = require("bcryptjs");
const GoogleStrategy = require("passport-google-oauth20").Strategy;
const flash = require("connect-flash");
const mainRoute = require("./routes/main");
const Transaction = require("./models/transactions");
const Pending = require("./models/pending");
const isLoggedIn = require("./middleware");
const methodOverride = require("method-override");
const Recipients = require("./models/recipients");
const expressError = require("./utils/expressError");
const { errorMonitor } = require('stream');
const helmet = require("helmet");

app.use(
    helmet({
        contentSecurityPolicy: false
    })
);
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.engine("ejs", ejsMate);
app.use(express.static(path.join(__dirname, "/public")));
app.use(express.json())
app.use(express.urlencoded({ extended: true }));
app.use(methodOverride('_method'));

app.use(session({
    secret: "trustflowsecret",
    resave: false,
    saveUninitialized: false
}));
app.use(flash());

// Passport
app.use(passport.initialize());
app.use(passport.session());
passport.use(User.createStrategy())
passport.serializeUser(User.serializeUser())
passport.deserializeUser(User.deserializeUser())

passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: process.env.GOOGLE_CALLBACK_URL
}, async (accessToken, refreshToken, profile, done) => {
    try {
        let user = await User.findOne({
            googleId: profile.id
        })
        if (user) {
            return done(null, user)
        }

        user = await User.create({
            name: profile.displayName,
            email: profile.emails[0].value,
            googleId: profile.id,
            isGoogleUser: true,
            accountNumber: "TF" + Date.now(),
            balance: 0
        })

        return done(null, user)
    } catch (err) {
        return done(err, null)
    }
}))


async function main() {
    await mongoose.connect(mongo_URL);
    console.log("Database connected!");
    app.listen(process.env.PORT, () => {
        console.log("Server is listening to port!");
    })
}
main().catch((err) => {
    console.log(err);
});


// Flash
app.use((req, res, next) => {
    res.locals.successMsg = req.flash("success");
    res.locals.errorMsg = req.flash("error");

    res.locals.currUser = req.user;
    next();
});

// Routes
app.get("/", (req, res) => {
    res.send("Landing Page");
});
app.use("/", userRoute);
app.use("/", mainRoute);

// Error Handling Middleware

//1.No route
app.use((req, res, next) => {
    if (req.originalUrl.startsWith("/.well-known")) {
        return res.status(204).end();
    }

    next(new expressError(404, "Page not found"));
});
// 2.Global Error Handling
app.use((err, req, res, next) => {
    let {
        status = 500,
        message = "Something went wrong"
    } = err;
    console.log(err);

    res.status(status).render("error.ejs", {
        message
    });
});

