const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    _id: {
      type: mongoose.Schema.Types.ObjectId,
      auto: true,
    },

    whatsapp_number: {
      type: String,
      default: null,
    },
    gouni_password: {
      type: String,
      default: null,
    },

    gouni_username: {
      type: String,
      default: null,
    },

    hostel: {
      type: String,
      default: null,
    },

    block: {
      type: String,
      default: null,
    },

    room: {
      type: String,
      default: null,
    },

    bunk: {
      type: String,
      default: null,
    },

    email: {
      type: String,
      required: true,
      unique: true,
    },

    faculty: {
      type: String,
      default: null,
    },

    password: {
      type: String,
      required: true,
    },

    count: {
      type: Number,
      default: 1,
    },

    created_at: {
      type: Date,
      default: Date.now,
    },

    done: {
      type: Boolean,
      default: false,
    },

    portalOpened: {
      type: Boolean,
      default: false,
    },

    modifiedDate: {
      type: Date,
    },
  },
  {
    collection: "Students",
    timestamps: false,
  },
);
const User = mongoose.models.Student || mongoose.model("Student", userSchema);
module.exports = User;
