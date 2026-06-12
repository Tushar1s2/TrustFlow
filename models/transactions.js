const mongoose = require("mongoose");
const Schema = mongoose.Schema;

const transactionSchema = new mongoose.Schema({
    name: {
        type: String,
        default: "RazorPay Order"
    },
    transactionUser: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User"
    },
    amount: Number,
    type: {
        type: String,
        enum: ["deposit", "withdraw"]
    },
    message: {
        type: String,
        default:""
    },
    status: {
        type: String,
        enum: ["pending", "success", "failed"],
        default: "pending"
    },

    razorpayOrderId: String,

    razorpayPaymentId: String

}, { timestamps: true });

module.exports = mongoose.model("transaction", transactionSchema);
