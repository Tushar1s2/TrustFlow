const mongoose = require("mongoose");
const Schema = mongoose.Schema;

const recipientSchema=new Schema({

    recipientOwner:{
        type:mongoose.Schema.Types.ObjectId,
        ref:'User',
        required:true
    },
    recipientName:{
        type:String,
        required:true
    },
    phoneNumber:{
        type:String,
        required:true
    }
},{timestamps:true});

module.exports=mongoose.model('recipient',recipientSchema);
