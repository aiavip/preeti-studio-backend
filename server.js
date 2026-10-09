const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const { Resend } = require("resend");
const Booking = require("./models/Booking");
require("dotenv").config();

const app = express();

const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());


// ===============================
// MongoDB Connection
// ===============================

mongoose.connect(process.env.MONGODB_URI)
    .then(() => {
        console.log("MongoDB Connected Successfully!");
    })
    .catch((error) => {
        console.log("MongoDB Connection Failed:");
        console.log(error.message);
    });


// ===============================
// Home Route
// ===============================

app.get("/", (req, res) => {
    res.send("Preeti Studio Backend is Running!");
});


// ===============================
// Gmail Notification
// ===============================

// ===============================
// Resend Email Notification
// ===============================

const resend = new Resend(process.env.RESEND_API_KEY);

async function sendBookingEmail(booking) {

    try {

        await resend.emails.send({

            from: "Preeti Studio <booking@preetistudio.online>",

            to: process.env.ADMIN_EMAIL,

            subject: `New Booking Request - ${booking.name}`,

            text: `
New Booking Request - Preeti Studio

Name: ${booking.name}
Phone: ${booking.phone}
Event Type: ${booking.eventType}
Event Date: ${booking.date}
Location: ${booking.location}
Service: ${booking.service}
Message: ${booking.message}
Request ID: ${booking.requestId}
            `
        });

        console.log("Booking email sent successfully!");

    } catch (error) {

        console.log("Booking email failed:");
        console.log(error.message);

    }
}


// ===============================
// Booking API
// ===============================


/* ===============================
   Booking API - Multiple Events
================================ */
app.post("/api/bookings", async (req, res) => {
    try {
        const {
            requestId,
            bookingPerson,
            guardian,
            eventSide,
            eventLocation,
            events,
            message
        } = req.body;

        if (!requestId) {
            return res.status(400).json({
                success: false,
                message: "Request ID required."
            });
        }

        if (
            !bookingPerson?.name ||
            !bookingPerson?.phone ||
            !bookingPerson?.email ||
            !guardian?.name ||
            !guardian?.phone ||
            !eventSide ||
            !eventLocation?.trim() ||
            !Array.isArray(events) ||
            events.length === 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Please provide all required booking details."
            });
        }

        if (!["Bride (Girls)", "Groom (Boys)"].includes(eventSide)) {
            return res.status(400).json({
                success: false,
                message: "Invalid event side."
            });
        }

        for (const event of events) {
            if (
                !event.type ||
                !event.date ||
                !event.startTime ||
                !event.endDate ||
                !event.endTime ||
                !Array.isArray(event.services) ||
                event.services.length === 0
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Each event needs dates, times and at least one service."
                });
            }

            const start = new Date(`${event.date}T${event.startTime}`);
            const end = new Date(`${event.endDate}T${event.endTime}`);

            if (
                Number.isNaN(start.getTime()) ||
                Number.isNaN(end.getTime()) ||
                end <= start
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Event end date/time must be after start date/time."
                });
            }
        }

        const firstEvent = events[0];
        const allServices = [
            ...new Set(events.flatMap(event => event.services))
        ];

        const newBooking = new Booking({
            requestId,

            // Legacy fields for existing Admin Panel and email
            name: bookingPerson.name.trim(),
            phone: bookingPerson.phone.trim(),
            eventType: firstEvent.type,
            date: firstEvent.date,
            location: eventLocation.trim(),
            service: allServices.join(", "),
            message: message || "",

            // New booking fields
            bookingEmail: bookingPerson.email.trim(),
            guardian: {
                isSelf: Boolean(guardian.isSelf),
                name: guardian.name.trim(),
                phone: guardian.phone.trim(),
                email: guardian.email || ""
            },
            eventSide,
            eventLocation: eventLocation.trim(),
            events
        });

        await newBooking.save();

        console.log("New booking saved to MongoDB!");

        sendBookingEmail(newBooking).catch(error => {
            console.log("Booking email failed:", error.message);
        });

        return res.status(201).json({
            success: true,
            message: "Booking saved successfully!",
            bookingId: newBooking._id
        });

    } catch (error) {
        if (error.code === 11000) {
            return res.json({
                success: true,
                message: "Booking request already received."
            });
        }

        console.log("Booking save failed:");
        console.log(error.message);

        return res.status(500).json({
            success: false,
            message: "Booking save failed."
        });
    }
});



// ===============================
// Admin Authentication
// ===============================

function adminAuth(req, res, next) {

    const adminPassword =
        req.headers["x-admin-password"];

    if (!adminPassword) {

        return res.status(401).json({

            success: false,
            message: "Admin password required."

        });

    }

    if (
        adminPassword !==
        process.env.ADMIN_PASSWORD
    ) {

        return res.status(403).json({

            success: false,
            message: "Invalid admin password."

        });

    }

    next();

}


// ===============================
// Admin Bookings API
// ===============================

app.get(
    "/api/admin/bookings",
    adminAuth,
    async (req, res) => {

        try {

            const bookings =
                await Booking.find()
                    .sort({
                        createdAt: -1
                    });

            res.json({

                success: true,
                bookings: bookings

            });

        } catch (error) {

            console.log("Admin booking fetch failed:");
            console.log(error.message);

            res.status(500).json({

                success: false,
                message: "Failed to fetch bookings."

            });

        }

    }
);
// ===============================
// Delete Booking API
// ===============================

app.delete(
    "/api/admin/bookings/:id",
    adminAuth,
    async (req, res) => {

        try {

            const deletedBooking =
                await Booking.findByIdAndDelete(
                    req.params.id
                );

            if (!deletedBooking) {

                return res.status(404).json({

                    success: false,
                    message: "Booking not found."

                });

            }

            console.log(
                `Booking deleted: ${deletedBooking._id}`
            );

            res.json({

                success: true,
                message: "Booking deleted successfully."

            });

        } catch (error) {

            console.log("Booking delete failed:");
            console.log(error.message);

            res.status(500).json({

                success: false,
                message: "Failed to delete booking."

            });

        }

    }
);

// ===============================
// Server Start
// ===============================

app.listen(PORT, () => {

    console.log(
        `Server is running at http://localhost:${PORT}`
    );

});