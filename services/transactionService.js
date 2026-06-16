const User = require("../models/user");
const Transaction = require("../models/transactions");
const mongoose = require("mongoose");
const expressError=require("../utils/expressError");

async function deposit({ userId, orderId, paymentId }) {
    const transaction = await Transaction.findOne({ razorpayOrderId: orderId });
    if (!transaction) {
        throw new expressError(404,"Transaction not found");
    }
    if (transaction.status === "success") {
        throw new expressError(409,"Already processed");
    }
    await User.findByIdAndUpdate(userId, {
        $inc: {
            balance: transaction.amount,
            totalIncome: transaction.amount
        }
    }
    );
    transaction.status = "success";
    transaction.razorpayPaymentId = paymentId;
    await transaction.save();
    return transaction.amount;
};


async function transfer({ sender, recipient, amount, message }) {
    if (sender.balance < amount) {
        throw new expressError(422,"Insufficient balance");
    }
    if (sender._id.equals(recipient._id)) {
        throw new expressError(425,
            "Cannot transfer money to yourself"
        );
    }
    try {
        await User.findByIdAndUpdate(
            sender._id,
            {
                $inc: {
                    balance: -amount,
                    totalExpense: amount
                }
            }
        );
        await User.findByIdAndUpdate(
            recipient._id,
            {
                $inc: {
                    balance: amount,
                    totalIncome: amount
                }
            }
        );
        const senderTransaction = new Transaction({
            name: recipient.name,
            transactionUser: sender._id,
            amount,
            type: "withdraw",
            message,
            status: "success"
        });
        await senderTransaction.save();
        const recipientTransaction = new Transaction({
            name: sender.name,
            transactionUser: recipient._id,
            amount,
            type: "deposit",
            message,
            status: "success"
        });
        await recipientTransaction.save();
        return true;
    } catch (err) {
        console.log(err);
        throw new expressError(
            "Transfer failed: " + err.message
        );
    }
};

module.exports = { deposit, transfer };