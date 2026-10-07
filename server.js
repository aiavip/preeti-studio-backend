<<<<<<< HEAD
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
// WhatsApp Webhook Verification
// ===============================

app.get("/webhook", (req, res) => {

    const mode = req.query["hub.mode"];
    const token = req.query["hub.verify_token"];
    const challenge = req.query["hub.challenge"];

    if (
        mode === "subscribe" &&
        token === process.env.WHATSAPP_VERIFY_TOKEN
    ) {

        console.log("WhatsApp Webhook Verified!");

        return res.status(200).send(challenge);

    }

    console.log("WhatsApp Webhook Verification Failed.");

    res.sendStatus(403);
});


// ===============================
// WhatsApp Webhook
// ===============================

app.post("/webhook", (req, res) => {

    console.log("WhatsApp Webhook Received:");

    console.log(JSON.stringify(req.body, null, 2));

    res.sendStatus(200);
});


// ===============================
// Send WhatsApp Notification (Updated)
// ===============================
// ===============================
// Send WhatsApp Notification (Axios Stable Version)
// ===============================
// ===============================
// Send WhatsApp Notification (Exact Fixed URL)
// ===============================
// ===============================
// Send WhatsApp Notification
// ===============================

async function sendWhatsAppNotification(booking) {

    try {

        const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
        const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
        const adminPhone = process.env.WHATSAPP_ADMIN_PHONE;

        if (!phoneNumberId || !accessToken || !adminPhone) {
            console.log("WhatsApp environment variables are missing.");
            return;
        }

        const axios = require("axios");

        const metaUrl =
            `https://graph.facebook.com/v25.0/${phoneNumberId}/messages`;

        const response = await axios.post(
            metaUrl,
            {
                messaging_product: "whatsapp",
                to: adminPhone,
                type: "text",
                text: {
                    body: "Test message from Preeti Studio backend."
                }
            },
            {
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    "Content-Type": "application/json"
                }
            }
        );

        console.log("WhatsApp notification sent successfully!");
        console.log(
            "Meta Response:",
            JSON.stringify(response.data, null, 2)
        );

    } catch (error) {

        console.log("WhatsApp notification error:");

        if (error.response) {
            console.log(
                "Meta API Response Error:",
                JSON.stringify(error.response.data, null, 2)
            );
        } else {
            console.log(error.message);
        }
    }
}





// ===============================
// Booking API
// ===============================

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


        console.log(
            "New booking saved to MongoDB!"
        );


        // Send WhatsApp notification
        await sendWhatsAppNotification(
            newBooking
        );


        res.json({

            success: true,

            message:
                "Booking saved successfully!"

        });


    } catch (error) {


        // Duplicate request ID
        if (error.code === 11000) {

            console.log(
                "Duplicate booking request blocked."
            );


            return res.json({

                success: true,

                message:
                    "Booking request already received."

            });

        }


        console.log(
            "Booking save failed:"
        );

        console.log(
            error.message
        );


        res.status(500).json({

            success: false,

            message:
                "Booking save failed."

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

            message:
                "Admin password required."

        });

    }


    if (
        adminPassword !==
        process.env.ADMIN_PASSWORD
    ) {

        return res.status(403).json({

            success: false,

            message:
                "Invalid admin password."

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

                bookings:
                    bookings

            });

        } catch (error) {

            console.log(
                "Admin booking fetch failed:"
            );

            console.log(
                error.message
            );


            res.status(500).json({

                success: false,

                message:
                    "Failed to fetch bookings."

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

=======
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const nodemailer = require("nodemailer");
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
// WhatsApp Webhook Verification
// ===============================

app.get("/webhook", (req, res) => {

    const mode = req.query["hub.mode"];
    const token = req.query["hub.verify_token"];
    const challenge = req.query["hub.challenge"];

    if (
        mode === "subscribe" &&
        token === process.env.WHATSAPP_VERIFY_TOKEN
    ) {

        console.log("WhatsApp Webhook Verified!");

        return res.status(200).send(challenge);

    }

    console.log("WhatsApp Webhook Verification Failed.");

    res.sendStatus(403);
});


// ===============================
// WhatsApp Webhook
// ===============================

app.post("/webhook", (req, res) => {

    console.log("WhatsApp Webhook Received:");

    console.log(JSON.stringify(req.body, null, 2));

    res.sendStatus(200);
});



// ===============================
// Send WhatsApp Notification
// ===============================

// ===============================
// Gmail Notification
// ===============================

const emailTransporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

async function sendBookingEmail(booking) {

    try {

        await emailTransporter.sendMail({

            from: `"Preeti Studio" <${process.env.EMAIL_USER}>`,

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

        console.log(
            "Booking email sent successfully!"
        );

    } catch (error) {

        console.log(
            "Booking email failed:"
        );

        console.log(
            error.message
        );
    }
}



// ===============================
// Booking API
// ===============================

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


        console.log(
            "New booking saved to MongoDB!"
        );


        // Send Gmail notification
        sendBookingEmail(newBooking);


        res.json({

            success: true,

            message:
                "Booking saved successfully!"

        });


    } catch (error) {


        // Duplicate request ID
        if (error.code === 11000) {

            console.log(
                "Duplicate booking request blocked."
            );


            return res.json({

                success: true,

                message:
                    "Booking request already received."

            });

        }


        console.log(
            "Booking save failed:"
        );

        console.log(
            error.message
        );


        res.status(500).json({

            success: false,

            message:
                "Booking save failed."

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

            message:
                "Admin password required."

        });

    }


    if (
        adminPassword !==
        process.env.ADMIN_PASSWORD
    ) {

        return res.status(403).json({

            success: false,

            message:
                "Invalid admin password."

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

                bookings:
                    bookings

            });

        } catch (error) {

            console.log(
                "Admin booking fetch failed:"
            );

            console.log(
                error.message
            );


            res.status(500).json({

                success: false,

                message:
                    "Failed to fetch bookings."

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