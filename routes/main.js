const express = require("express");
const router = express.Router({ mergeParams: true });
const User = require("../models/user");
const Pending = require("../models/pending");
const Recipients = require("../models/recipients");
const Transaction = require("../models/transactions");
const { isLoggedIn, isPin } = require("../middleware");
const bcrypt = require("bcryptjs");
const razorPay = require("../config/razorpay");
const transactionService = require("../services/transactionService");
const userService = require("../services/userService");
const crypto = require("crypto");
const expressError = require("../utils/expressError");
const wrapAsync = require("../utils/wrapAsync");
const { validatePending, validateRecipient } = require("../middleware");
const rateLimit = require("express-rate-limit");
const { logAction } = require("../services/auditLog");
const { isAccountLocked,handleFailedPin,resetFailedPinAttempts } = require("../services/accountLockService");

const forgotPasswordLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 3
});
const transferLimiter = rateLimit({
    windowMs: 1 * 60 * 1000,
    max: 10,

    handler: (req, res) => {
        req.flash(
            "error",
            "Too many transfer attempts. Try again later."
        );
        res.redirect("/transfer-money");
    }
});
const addMoneyLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    max: 10
});
const deleteAccountLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 3
});

// Dashboard
router.get("/dashboard", isLoggedIn, wrapAsync(async (req, res) => {
    let currPage = "dashboard";
    let pendingData = await Pending.find({ pendingUser: req.user._id }).sort({ dueDate: 1 }).limit(4);;;
    const transactionData = await Transaction.find({
        transactionUser: req.user._id,
        status: {
            $nin: ["failed", "pending"]
        }
    }).sort({ createdAt: -1 }).limit(4);
    const user = await User.findById(req.user._id);
    const now = new Date();
    const daysPassed = (now - user.lastResetDate) / (1000 * 60 * 60 * 24);

    if (daysPassed >= 30) {
        user.totalIncome = 0;
        user.totalExpense = 0;
        user.lastResetDate = now;

        await user.save();
    }
    const saving = user.totalIncome - user.totalExpense;
    res.render(`main/dashboard.ejs`, { currPage, pendingData, transactionData, saving });
}));

// Pending
router.get("/pending", isLoggedIn, wrapAsync(async (req, res) => {
    let currPage = "pending";
    let pendingData = await Pending.find({ pendingUser: req.user._id }).sort({ dueDate: 1 });;
    res.render("main/pending/pending.ejs", { currPage, pendingData });
}));

router.get("/pending/new", isLoggedIn, (req, res) => {
    let currPage = "pending";
    res.render("main/pending/pending-new.ejs", { currPage });
})
router.post("/pending/new", isLoggedIn, validatePending, wrapAsync(async (req, res) => {
    const pendingData = req.body.Pending;
    const registered = new Pending({
        pendingUser: req.user._id,
        billName: pendingData.billName,
        paymentAddress: pendingData.paymentAddress,
        amount: pendingData.amount,
        dueDate: pendingData.dueDate
    });
    await registered.save();
    req.flash("success", "Pending Bill added");
    res.redirect("/pending");
}));

router.get("/pending/pay", (req, res) => {
    throw new expressError(501, "Feature Coming Soon!");
});


// Profile
router.get("/profile", wrapAsync(async (req, res) => {
    let currPage = "profile";
    let user = await User.findById(req.user._id);
    const formattedDob = user.dob.toISOString().split("T")[0];
    const fullAddress = `${user.address.street}, ${user.address.city}, ${user.address.state}, ${user.address.country}`;
    res.render("main/profile/profile.ejs", { currPage, user, formattedDob, fullAddress });
}));

// Profile-Save
router.put("/profile/save", wrapAsync(async (req, res) => {
    let { name, phoneNumber, dob } = req.body.User;
    const address = req.body.User.address;
    await User.findByIdAndUpdate(req.user._id, { name, phoneNumber, dob, address });
    req.flash("success", "Updated your profile");
    res.redirect('/profile');
}));

// Profile-Verify-signup
router.get("/profile/verify", wrapAsync(async (req, res) => {
    let currPage = "profile";
    let user = await User.findById(req.user._id);
    if (user.isGoogleUser) {
        return res.redirect("/profile/change-pin");
    }
    res.render("main/profile/profile-verify.ejs", { currPage });
}));

router.post("/profile/verify", forgotPasswordLimiter, wrapAsync(async (req, res) => {
    const { password, confirmPassword } = req.body;
    if (password !== confirmPassword) {
        req.flash("error", "Passwords do not match");
        return res.redirect("/profile/verify");
    }
    const user = await User.findById(req.user._id);
    const isMatch = await bcrypt.compare(
        password,
        user.password
    );
    if (!isMatch) {
        req.flash("error", "Incorrect password");
        return res.redirect("/profile/verify");
    }

    res.redirect("/profile/verify/change-pin-signup");
}));

router.get("/profile/verify/change-pin-signup", (req, res) => {
    let currPage = "profile";
    res.render("main/profile/signup-change.ejs", { currPage });
});
router.post("/profile/verify/change-pin-signup", wrapAsync(async (req, res) => {
    let { pin, confirmPin } = req.body;
    if (pin !== confirmPin) {
        req.flash("error", "PIN do not match");
        return res.redirect("/profile/verify/change-pin-signup");
    }
    let user = await User.findById(req.user._id);
    const lockStatus = await isAccountLocked(user);
    if (lockStatus.locked) {
        req.flash("error", lockStatus.message);
        return res.redirect("/profile/verify/change-pin-signup");
    }
    await user.setPassword(pin);
    await user.save();
    await logAction(req, "CHANGE_PIN", {});
    req.flash("success", "Updated your PIN");
    return res.redirect("/profile");
}));

//Profile-Change-PIN-Google
router.get("/profile/change-pin", isLoggedIn, (req, res) => {
    let currPage = "profile";
    res.render("main/profile/profile-changePin.ejs", { currPage });
});

router.post("/profile/change-pin", isLoggedIn, forgotPasswordLimiter, wrapAsync(async (req, res) => {
    let pin = req.body.pin?.trim();
    let confirmPin = req.body.confirmPin?.trim();
    if (pin !== confirmPin) {
        req.flash("error", "PINs do not match");
        return res.redirect("/profile/change-pin");
    }
    const user = await User.findById(req.user._id);
    const lockStatus = await isAccountLocked(user);
    if (lockStatus.locked) {
        req.flash("error", lockStatus.message);
        return res.redirect("/profile/change-pin");
    }
    const hashedPin = await bcrypt.hash(pin, 10);
    await User.findByIdAndUpdate(req.user._id, { pin: hashedPin });
    await logAction(req, "CHANGE_PIN", {});
    req.flash("success", "PIN changed successfully");
    res.redirect("/profile");
}));
//Profile Delete
router.delete(
    "/profile/delete",
    isLoggedIn, deleteAccountLimiter,
    wrapAsync(async (req, res, next) => {

        const { pin, password } = req.body;

        const user = await User.findById(
            req.user._id
        );
        const lockStatus = await isAccountLocked(user);

        if (lockStatus.locked) {
            req.flash("error", lockStatus.message);
            return res.redirect("/profile");
        }

        if (!pin) {
            req.flash(
                "error",
                "PIN is required"
            );
            return res.redirect(
                "/profile"
            );
        }

        let isValidPin = false;

        if (user.isGoogleUser) {
            isValidPin =
                await bcrypt.compare(
                    pin,
                    user.pin
                );
        } else {
            const authResult =
                await user.authenticate(
                    pin
                );

            isValidPin =
                authResult.user
                    ? true
                    : false;
        }

        if (!isValidPin) {
            await handleFailedPin(user);

            req.flash(
                "error",
                "Invalid PIN"
            );
            return res.redirect(
                "/profile"
            );
        }
        await resetFailedPinAttempts(user);
        if (!user.isGoogleUser) {

            if (!password) {
                req.flash(
                    "error",
                    "Password is required"
                );
                return res.redirect(
                    "/profile"
                );
            }

            const isValidPassword =
                await bcrypt.compare(
                    password,
                    user.password
                );

            if (!isValidPassword) {
                req.flash(
                    "error",
                    "Invalid Password"
                );
                return res.redirect(
                    "/profile"
                );
            }
        }

        // Delete all user related data
        await userService.deleteAccount(
            user._id
        );
        await logAction(req, "DELETE_ACCOUNT", {});
        // Logout user
        req.logout((err) => {

            if (err) {
                return next(err);
            }

            req.flash(
                "success",
                "Account deleted successfully"
            );

            res.redirect("/");
        });

    })
);
// Signup-ForgetPassword
router.get("/profile/verify/forget", (req, res) => {
    let currPage = "profile";
    res.render("main/profile/forget-password.ejs", { currPage });
});
router.post("/profile/verify/forget", wrapAsync(async (req, res) => {
    let { pin, confirmPin } = req.body;

    if (pin !== confirmPin) {
        req.flash("error", "PIN does not match");
        return res.redirect("/profile/verify/forget");
    }
    let user = await User.findById(req.user._id);
    const lockStatus = await isAccountLocked(user);
    if (lockStatus.locked) {
        req.flash("error", lockStatus.message);
        return res.redirect("/profile/verify/forget");
    }
    const result = await user.authenticate(pin);
    if (!result.user) {
        await handleFailedPin(user);
        req.flash(
            "error",
            "Incorrect PIN"
        );
        return res.redirect(
            "/profile/verify/forget"
        );
    }
    await resetFailedPinAttempts(user);
    req.flash(
        "success",
        "PIN verified"
    );
    return res.redirect(
        "/profile/verify/change-pin-signup"
    );
}));

// Recipents
router.get("/recipients", wrapAsync(async (req, res) => {
    let currPage = "recipients";
    let recipients = await Recipients.find({ recipientOwner: req.user._id });
    res.render("main/recipients/recipients.ejs", { currPage, recipients });
}));
router.get("/recipients/new", (req, res) => {
    let currPage = "recipients";
    res.render("main/recipients/recipients-new.ejs", { currPage });
});
router.post("/recipients/new", validateRecipient, wrapAsync(async (req, res) => {
    let { recipientName, phoneNumber } = req.body.Recipients;
    let user = await User.findOne({
        phoneNumber: phoneNumber
    });
    const userId = user._id;
    const userPhoneNumber = user.phoneNumber;
    if (!user) {
        req.flash("error", "User not found");
        return res.redirect("/recipients/new");
    }
    let registered = new Recipients({
        recipientOwner: req.user._id,
        recipientName: recipientName,
        phoneNumber: phoneNumber
    });
    await registered.save();
    await logAction(req, "ADD_RECIPIENT", {
        userId,
        userPhoneNumber
    });
    req.flash("success", "Updated Your recipients list");
    res.redirect("/recipients");
}));

router.get("/transfer-money/:phoneNumber", isLoggedIn, wrapAsync(async (req, res) => {
    let currPage = "transfer";
    const recipientData = await Recipients.find({
        recipientOwner: req.user._id
    });
    res.render("main/transfer/transfer.ejs", {
        currPage,
        recipientData,
        selectedPhoneNumber: req.params.phoneNumber
    });
}));

// Add-Money
router.get("/add-money", wrapAsync(async (req, res) => {
    let currPage = "add-money";
    let user = await User.findById(req.user._id);
    res.render("main/addMoney/add-money.ejs", { currPage, user, razorpayKey: process.env.RAZORPAY_KEY_ID });
}));
router.post("/create-order", isLoggedIn, addMoneyLimiter, async (req, res) => {
    try {
        const amount = Number(req.body.amount);
        if (!amount || amount < 100 || amount > 100000) {
            return res.status(400).json({
                success: false,
                message: "Amount must be between ₹100 and ₹100000"
            });
        }
        const order = await razorPay.orders.create({
            amount: amount * 100, // paise
            currency: "INR",
            receipt: `wallet_${Date.now()}`
        });
        await Transaction.create({
            transactionUser: req.user._id,
            amount,
            type: "deposit",
            status: "pending",
            razorpayOrderId: order.id
        });
        res.json({ success: true, order });
    } catch (err) {
        console.error("Razorpay order creation failed:", err);
        res.status(500).json({ success: false, message: "Order creation failed" });
    }
});
router.post(
    "/verify-payment", isLoggedIn, wrapAsync(async (req, res) => {
        try {
            const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
            const generatedSignature = crypto.createHmac("sha256", process.env.RAZORPAY_KEY_SECRET).update(razorpay_order_id + "|" + razorpay_payment_id).digest("hex");
            const isAuthentic = generatedSignature === razorpay_signature;
            if (!isAuthentic) {
                return res.json({
                    success: false
                });
            }
            const amount = await transactionService.deposit({
                userId: req.user._id,
                orderId: razorpay_order_id,
                paymentId: razorpay_payment_id
            });
            await logAction(req, "ADD_MONEY", { amount });
            res.json({
                success: true
            });
        } catch (err) {
            console.log(err);
            res.status(500).json({
                success: false
            });
        }
    }));


// Transactions
router.get("/transactions", isLoggedIn, wrapAsync(async (req, res) => {
    let currPage = "transactions"
    const transactionData = await Transaction.find({ transactionUser: req.user._id }).sort({ createdAt: -1 });
    res.render("main/transactions/transaction.ejs", { currPage, transactionData });
}));

// Transfer-Money
router.get("/transfer-money", isLoggedIn, wrapAsync(async (req, res) => {
    let currPage = "transfer";
    let recipientData = await Recipients.find({ recipientOwner: req.user._id });
    res.render("main/transfer/transfer.ejs", { currPage, recipientData, selectedPhoneNumber: null });
}));


router.post("/transfer-money", isLoggedIn, transferLimiter, wrapAsync(async (req, res) => {

    const { phoneNumber, message, pin } = req.body;
    const amount = Number(req.body.amount);
    const recipient = await User.findOne({
        phoneNumber: Number(phoneNumber)
    });
    const recipientId = recipient._id;
    const recipientPhoneNumber = recipient.phoneNumber;
    if (!recipient) {
        req.flash("error", "Recipient not found");
        return res.redirect("/transfer-money");
    }
    const sender = await User.findById(req.user._id);
    const lockStatus = await isAccountLocked(sender);
    if (lockStatus.locked) {
        req.flash("error", lockStatus.message);
        return res.redirect("/transfer-money");
    }

    if (!amount || amount < 100 || amount > 100000) {
        req.flash(
            "error",
            "Amount must be between ₹100 and ₹100000"
        );
        return res.redirect("/transfer-money");
    }
    if (sender._id.equals(recipient._id)) {
        req.flash(
            "error",
            "You cannot transfer money to yourself"
        );
        return res.redirect("/transfer-money");
    }
    if (sender.balance < amount) {
        req.flash(
            "error",
            "Insufficient balance"
        );
        return res.redirect("/transfer-money");
    }
    if (!pin) {
        req.flash(
            "error",
            "PIN is required"
        );
        return res.redirect("/transfer-money");
    }
    let isValidPin = false;
    if (sender.isGoogleUser) {
        isValidPin = await bcrypt.compare(
            pin,
            sender.pin
        );
    } else {
        const authResult =
            await sender.authenticate(pin);

        isValidPin =
            authResult.user ? true : false;
    }
    if (!isValidPin) {
        req.flash(
            "error",
            "Invalid PIN"
        );
        return res.redirect("/transfer-money");
    }
    await transactionService.transfer({
        sender,
        recipient,
        amount,
        message
    });
    await logAction(req, "TRANSFER_MONEY", {
        recipientId,
        recipientPhoneNumber,
        amount
    });
    req.flash(
        "success",
        "Money transferred successfully"
    );
    return res.redirect("/transactions");

}));

module.exports = router; 