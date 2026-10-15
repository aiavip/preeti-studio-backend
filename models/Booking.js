
const mongoose = require("mongoose");

const eventSchema = new mongoose.Schema(
    {
        type: {
            type: String,
            required: true
        },

        date: {
            type: String,
            required: true
        },


        startTime: {
            type: String,
            default: ""
        },

        endDate: {
            type: String,
            default: ""
        },

        endTime: {
            type: String,
            default: ""
        },


        services: {
            type: [String],
            required: true
        }
    },
    { _id: false }
);

const bookingSchema = new mongoose.Schema(
    {
        // Existing fields retained for Admin Panel compatibility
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
        },
        // customer signature start
        // Customer signature (kept out of normal booking queries)
signature: {
    type: String,
    default: "",
    select: false
},

signatureMode: {
    type: String,
    enum: ["draw", "upload"],
    default: "draw"
},
         // customer signature end
// Signature consent
        signatureConsent: {
            type: Boolean,
            default: false
        },

        signatureConsentAt: {
            type: Date,
            default: null
        },

        // New booking person details
        bookingEmail: {
            type: String,
            required: true
        },

        // Guardian details
        guardian: {
            isSelf: {
                type: Boolean,
                default: true
            },

            name: {
                type: String,
                required: true
            },

            phone: {
                type: String,
                required: true
            },

            email: {
                type: String,
                default: ""
            }
        },

        // Common details for all events in this booking
        eventSide: {
            type: String,
            enum: ["Bride (Girls)", "Groom (Boys)"],
            required: true
        },

        eventLocation: {
            type: String,
            required: true
        },

        // All functions belonging to this booking
        events: {
            type: [eventSchema],
            required: true,
            validate: {
                validator: function (events) {
                    return events.length > 0;
                },
                message: "At least one event is required."
            }
        }
    },

    {
        timestamps: true
    }
);

const Booking = mongoose.model("Booking", bookingSchema);

module.exports = Booking;
