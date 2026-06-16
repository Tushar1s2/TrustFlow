const mongoose = require("mongoose");

const auditLogSchema = new mongoose.Schema({
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    phoneNumber: {
      type: String,
      required: true,
    },
    action:{
      type: String,
      enum: ["LOGIN_SUCCESS","LOGOUT","CHANGE_PASSWORD","CHANGE_PIN","ADD_MONEY","TRANSFER_MONEY","ADD_RECIPIENT","DELETE_RECIPIENT","DELETE_ACCOUNT",],
      required: true,
    },
    ipAddress: {
      type: String,
    },
    details: {
      type: Object,
      default: {},
    },
  },{timestamps: true,}
);

module.exports = mongoose.model("AuditLog",auditLogSchema);