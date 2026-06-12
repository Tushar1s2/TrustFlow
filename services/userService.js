const User = require("../models/user");
const Transaction = require("../models/transactions");
const Recipient = require("../models/recipients");
const Pending = require("../models/pending");
const mongoose = require("mongoose");
const expressError = require("../utils/expressError");

async function deleteAccount(userId) {

    await Pending.deleteMany({
        pendingUser: userId
    });

    await Transaction.deleteMany({
        transactionUser: userId
    });

    await Recipient.deleteMany({
        recipientOwner: userId
    });

    await User.findByIdAndDelete(
        userId
    );
}

module.exports = {
    deleteAccount
};
