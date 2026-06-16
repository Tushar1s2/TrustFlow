const AuditLog = require("../models/auditLog");

async function logAction(req,action,details = {}) {
    
    return await AuditLog.create({
        userId: req.user._id,
        phoneNumber: req.user.phoneNumber,
        action,
        ipAddress: req.ip,
        details,
    });
}

module.exports = {
    logAction,
};