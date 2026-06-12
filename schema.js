const joi = require("joi");


// User Schema
const userSchema = joi.object({
    name: joi.string().required(),
    email: joi.string().email().required(),
    pin: joi.string().pattern(/^\d{4}$/).default(null).allow(null),
    phoneNumber: joi.string().pattern(/^[0-9]{10,15}$/).allow(null).default(null),
    dob: joi.date().allow(null).default(null),
    address: joi.object({
        street: joi.string().allow("", null),
        city: joi.string().allow("", null),
        state: joi.string().allow("", null),
        country: joi.string().allow("", null)
    }).default({})
});


// Pending Schema
const pendingSchema=joi.object({
    billName:joi.string().required(),
    amount:joi.number().positive().required(),
    dueDate:joi.date().min('now').required(),
    paymentAddress:joi.string().required()
});

// Recipient Schema
const recipientSchema=joi.object({
    recipientName:joi.string().required(),
    phoneNumber:joi.string().pattern(/^[0-9]{10,15}$/).required()
});

// Password Schema
const passwordSchema=joi.object({
    password: joi.string().min(8).required(),
});

// Pin Schema
const pinSchema = joi.object({
    pin: joi.string().pattern(/^\d{4}$/).required(),
    confirmPin: joi.string().required()
});

module.exports={userSchema,pendingSchema,recipientSchema,passwordSchema,pinSchema};
