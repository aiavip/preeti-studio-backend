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
// app.use(express.json()); replacing it by 
app.use(express.json({ limit: "2mb" }));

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
        const guardian = booking.guardian || {};
        const events = Array.isArray(booking.events) ? booking.events : [];

        // Customer signature ko email attachment ke liye prepare karein
        const signature = booking.signature || "";
        const signatureMatch = signature.match(
            /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/
        );

        const attachments = signatureMatch
            ? [{
                filename: "customer-signature.png",
                content: signatureMatch[1],
            }]
            : [];

        const eventDetails = events.map((event, index) => {
            const services = Array.isArray(event.services) && event.services.length
                ? event.services.join(", ")
                : "Not provided";

            return `
EVENT ${index + 1}
Event Type: ${event.type || "Not provided"}
Start Date: ${event.date || "Not provided"}
Start Time: ${event.startTime || "Not provided"}
End Date: ${event.endDate || "Not provided"}
End Time: ${event.endTime || "Not provided"}
Services: ${services}
`;
        }).join("\n------------------------------\n");

        const emailText = `
NEW BOOKING REQUEST - PREETI STUDIO

BOOKING REFERENCE
Request ID: ${booking.requestId || "Not provided"}
Booking Received: ${booking.createdAt
                ? new Date(booking.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
                : "Not provided"}

BOOKING PERSON
Name: ${booking.name || "Not provided"}
Phone: ${booking.phone || "Not provided"}
Email: ${booking.bookingEmail || "Not provided"}

GUARDIAN DETAILS
Same as booking person: ${guardian.isSelf ? "Yes" : "No"}
Name: ${guardian.name || "Not provided"}
Phone: ${guardian.phone || "Not provided"}
Email: ${guardian.email || "Not provided"}

COMMON EVENT DETAILS
Event Side: ${booking.eventSide || "Not provided"}
Event Location: ${booking.eventLocation || booking.location || "Not provided"}

ALL EVENTS
${eventDetails || "No event details available."}

CUSTOMER SIGNATURE
${signatureMatch ? "Customer signature is attached as a PNG image." : "No valid PNG signature was available."}

ADDITIONAL MESSAGE
${booking.message || "No message provided."}

--------------------------------
Preeti Studio
Wedding Photography & Videography
`;

        const result = await resend.emails.send({
            from: "Preeti Studio <booking@preetistudio.online>",
            to: process.env.ADMIN_EMAIL,
            subject: `New Booking Request - ${booking.name || "Customer"}`,
            text: emailText,
            attachments: attachments
        });

        if (result?.error) {
            throw new Error(result.error.message || "Resend email error");
        }

        console.log("Booking email sent successfully!");
        console.log("Signature attached:", attachments.length > 0);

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
    message,
    signature,
    signatureMode,
    signatureConsent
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
        // ===============================
// Signature Validation start
// ===============================

const signaturePrefix = "data:image/png;base64,";

if (
    typeof signature !== "string" ||
    !signature.startsWith(signaturePrefix) ||
    signature.length > 1_400_000 ||
    !["draw", "upload"].includes(signatureMode) ||
    signatureConsent !== true
) {
    return res.status(400).json({
        success: false,
        message: "A valid signature and consent are required."
    });
}

const signatureBuffer = Buffer.from(
    signature.slice(signaturePrefix.length),
    "base64"
);

const pngMagicBytes = Buffer.from([
    0x89, 0x50, 0x4E, 0x47,
    0x0D, 0x0A, 0x1A, 0x0A
]);

if (
    signatureBuffer.length === 0 ||
    signatureBuffer.length > 1024 * 1024 ||
    !signatureBuffer.subarray(0, 8).equals(pngMagicBytes)
) {
    return res.status(400).json({
        success: false,
        message: "Invalid signature image."
    });
}
 // ===============================
// Signature Validation end
// ===============================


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
                !Array.isArray(event.services) ||
                event.services.length === 0
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Each event needs a type, date, and at least one service."
                });
            }

            const startTime = event.startTime || "";
            const endDate = event.endDate || "";
            const endTime = event.endTime || "";

            // Check event duration only when all optional
            // date/time fields have been supplied.

            if (startTime && endDate && endTime) {
                const start = new Date(`${event.date}T${startTime}`);
                const end = new Date(`${endDate}T${endTime}`);

                if (
                    Number.isNaN(start.getTime()) ||
                    Number.isNaN(end.getTime()) ||
                    endDate < event.date ||
                    (endDate === event.date && endTime <= startTime)
                ) {
                    return res.status(400).json({
                        success: false,
                        message: "End date/time must be after start date/time."
                    });
                }
            }


            // Store empty strings when optional fields are omitted.
            event.startTime = startTime;
            event.endDate = endDate;
            event.endTime = endTime;
        }


        const firstEvent = events[0];
        const allServices = [
            ...new Set(events.flatMap(event => event.services))
        ];
console.log("Backend signature received:", !!signature);
console.log("Backend signature length:", signature?.length || 0);
console.log("Backend signature mode:", signatureMode);
console.log("Backend signature consent:", signatureConsent);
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
            // Customer signature
            signature: signature,
            signatureMode: signatureMode,
            signatureConsent: true,
            signatureConsentAt: new Date(),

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
        console.log("Saved booking ID:", newBooking._id);
console.log("Saved signature exists:", !!newBooking.signature);
console.log("Saved signature length:", newBooking.signature?.length || 0);
console.log("Saved signature mode:", newBooking.signatureMode);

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
        .select("+signature")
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