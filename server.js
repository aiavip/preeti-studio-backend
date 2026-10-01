const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const Booking = require("./models/Booking");
require("dotenv").config();

const app = express();

const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// MongoDB connection
mongoose.connect(process.env.MONGODB_URI)
    .then(() => {
        console.log("MongoDB Connected Successfully!");
    })
    .catch((error) => {
        console.log("MongoDB Connection Failed:");
        console.log(error.message);
    });

// Home route
app.get("/", (req, res) => {
    res.send("Preeti Studio Backend is Running!");
});

// Booking API
app.post("/api/bookings", async (req, res) => {
    try {

        if (!req.body.requestId) {
            return res.status(400).json({
                success: false,
                message: "Request ID required."
            });
        }

        const newBooking = new Booking({
            name: req.body.name,
            phone: req.body.phone,
            requestId: req.body.requestId,
            eventType: req.body.eventType,
            date: req.body.date,
            location: req.body.location,
            service: req.body.service,
            message: req.body.message
        });

        await newBooking.save();

        console.log("New booking saved to MongoDB!");

        res.json({
            success: true,
            message: "Booking saved successfully!"
        });

    } catch (error) {

        // Duplicate request ID
        if (error.code === 11000) {

            console.log("Duplicate booking request blocked.");

            return res.json({
                success: true,
                message: "Booking request already received."
            });
        }

        console.log("Booking save failed:");
        console.log(error.message);

        res.status(500).json({
            success: false,
            message: "Booking save failed."
        });
    }
});

// Admin authentication middleware
function adminAuth(req, res, next) {

    const adminPassword = req.headers["x-admin-password"];

    if (!adminPassword) {
        return res.status(401).json({
            success: false,
            message: "Admin password required."
        });
    }

    if (adminPassword !== process.env.ADMIN_PASSWORD) {
        return res.status(403).json({
            success: false,
            message: "Invalid admin password."
        });
    }

    next();
}

// Admin bookings API
app.get("/api/admin/bookings", adminAuth, async (req, res) => {

    try {

        const bookings = await Booking.find()
            .sort({ createdAt: -1 });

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
});

// Server start
app.listen(PORT, () => {
    console.log(`Server is running at http://localhost:${PORT}`);
});