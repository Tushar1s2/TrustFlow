const mongoose = require("mongoose");
const Schema = mongoose.Schema;
const passportLocalMongoose = require("passport-local-mongoose").default;

const userSchema = new Schema({
    email: {
        type: String,
        required: true,
        unique: true
    },
    password: {
        type: String,
        default: null
    },
    name: {
        type: String,
        required: true
    },
    phoneNumber: {
        type: Number,
        unique: true,
        sparse: true,
        default: null
    },
    dob: {
        type: Date,
        default: null
    },
    address: {
        street: {
            type: String,
            default: null
        },
        city: {
            type: String,
            default: null
        },
        state: {
            type: String,
            default: null
        },
        country: {
            type: String,
            default: null
        }
    },
    totalIncome: {
        type: Number,
        default: 0
    },

    totalExpense: {
        type: Number,
        default: 0
    },
    accountNumber: {
        type: String,
        unique: true
    },
    balance: {
        type: Number,
        default: 0
    },
    income: {
        type: String,
        default: 0
    },
    googleId: {
        type: String,
        default: null
    },
    isGoogleUser: {
        type: Boolean,
        default: false
    },
    lastResetDate: {
        type: Date,
        default: Date.now
    },
    pin: {
        type: String,
        default: null
    },
    failedPinAttempts: {
        type: Number,
        default: 0
    },

    lockUntil: {
        type: Date,
        default: null
    }
}, { timestamps: true });

userSchema.plugin(passportLocalMongoose, {
    usernameField: 'email',
    passwordField: 'pin'
});

module.exports = mongoose.model('User', userSchema);