const mongoose = require("mongoose");

const bookingSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true
        },

        phone: {
            type: String,
            required: true
        },

        requestId: {
            type: String,
            required: false,
            unique: true,
            sparse: true
        },

        eventType: {
            type: String,
            required: true
        },

        date: {
            type: String,
            required: true
        },

        location: {
            type: String,
            required: true
        },

        service: {
            type: String,
            required: true
        },

        message: {
            type: String,
            default: ""
        }
    },

    {
        timestamps: true
    }
);

const Booking = mongoose.model("Booking", bookingSchema);

module.exports = Booking;