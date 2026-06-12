const mongoose = require("mongoose");
const Schema = mongoose.Schema;

const pendingSchema = new Schema({
    pendingUser: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    billName: {
        type: String,
        required: true
    },
    amount: {
        type: Number,
        required: true
    },
    dueDate: {
        type: Date,
        required: true
    },
    status: {
        type: String,
        enum: ['Pending', 'Paid'],
        default: "Pending"
    },
    paymentAddress:{
        type: String,
        required: true
    },
}, { timestamps: true });

module.exports = mongoose.model("pending", pendingSchema);