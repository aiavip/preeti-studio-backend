const mongoose = require("mongoose");

const emailOtpSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true
    },

    type: {
      type: String,
      enum: ["otp", "sendLimit", "verification"],
      required: true
    },

    email: {
      type: String,
      default: null
    },

    otpHash: {
      type: String,
      default: null
    },

    attempts: {
      type: Number,
      default: 0
    },

    sendCount: {
      type: Number,
      default: 0
    },

    windowStartedAt: {
      type: Date,
      default: null
    },

    lastSentAt: {
      type: Date,
      default: null
    },

    expiresAt: {
      type: Date,
      required: true
    }
  },
  {
    timestamps: true
  }
);

// Automatically delete expired OTP and token records.
emailOtpSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 }
);

module.exports = mongoose.model("EmailOtp", emailOtpSchema);