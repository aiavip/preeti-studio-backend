const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const { Resend } = require("resend");
const Booking = require("./models/Booking");
const EmailOtp = require("./models/EmailOtp");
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

// ===============================
// EMAIL OTP VERIFICATION
// ===============================


const crypto = require("crypto");

const OTP_EXPIRY_MS = 10 * 60 * 1000;
const OTP_RESEND_WAIT_MS = 60 * 1000;
const OTP_SEND_WINDOW_MS = 15 * 60 * 1000;
const OTP_MAX_SENDS = 5;
const OTP_MAX_ATTEMPTS = 5;
const VERIFICATION_TOKEN_MS = 15 * 60 * 1000;

function normalizeEmail(email) {
    return typeof email === "string"
        ? email.trim().toLowerCase()
        : "";
}

function hashOtp(email, otp) {
    return crypto
        .createHash("sha256")
        .update(`${email}:${otp}`)
        .digest("hex");
}

function hashVerificationToken(token) {
    return crypto
        .createHash("sha256")
        .update(token)
        .digest("hex");
}
async function findEmailVerification(token, email) {
    if (!token) {
        return null;
    }

    return await EmailOtp.findOne({
        key: `verification:${hashVerificationToken(token)}`,
        type: "verification",
        email: normalizeEmail(email),
        expiresAt: { $gt: new Date() }
    });
}


// SEND OTP
app.post("/api/email-otp/send", async (req, res) => {
    try {
        const email = normalizeEmail(req.body.email);

        if (
            email.length > 254 ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        ) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid email address."
            });
        }

        const now = Date.now();
        const sendLimitKey = `sendLimit:${email}`;

        let limit = await EmailOtp.findOne({
            key: sendLimitKey,
            type: "sendLimit"
        });

        if (
            !limit ||
            now - new Date(limit.windowStartedAt).getTime() >= OTP_SEND_WINDOW_MS
        ) {
            if (!limit) {
                limit = new EmailOtp({
                    key: sendLimitKey,
                    type: "sendLimit",
                    email,
                    otpHash: null,
                    attempts: 0,
                    sendCount: 0,
                    windowStartedAt: new Date(now),
                    lastSentAt: new Date(0),
                    expiresAt: new Date(now + OTP_SEND_WINDOW_MS)
                });
            } else {
                limit.sendCount = 0;
                limit.windowStartedAt = new Date(now);
                limit.lastSentAt = new Date(0);
                limit.expiresAt = new Date(now + OTP_SEND_WINDOW_MS);
            }
        }

        if (limit.sendCount >= OTP_MAX_SENDS) {
            return res.status(429).json({
                success: false,
                message: "Too many OTP requests. Please try again after 15 minutes."
            });
        }

        if (
            now - new Date(limit.lastSentAt).getTime() <
            OTP_RESEND_WAIT_MS
        ) {
            return res.status(429).json({
                success: false,
                message: "Please wait 60 seconds before requesting another OTP."
            });
        }

        const previousSendCount = limit.sendCount;
        const previousLastSentAt = limit.lastSentAt;

        limit.sendCount++;
        limit.lastSentAt = new Date(now);
        limit.expiresAt = new Date(
            new Date(limit.windowStartedAt).getTime() + OTP_SEND_WINDOW_MS
        );

        await limit.save();

        const otp = String(crypto.randomInt(100000, 1000000));

        let result;

        try {
            result = await resend.emails.send({
                from: "Preeti Studio <booking@preetistudio.online>",
                to: email,
                subject: "Your Preeti Studio Email Verification OTP",
                text:
                    `Your Preeti Studio verification OTP is ${otp}.\n\n` +
                    "This OTP expires in 10 minutes. Do not share it with anyone.",
                html: `
            <div style="font-family:Arial,sans-serif;max-width:500px;margin:auto;padding:24px;color:#222">
                <h2 style="color:#b68a32">Preeti Studio</h2>
                <p>Use the following OTP to verify your email address:</p>
                <div style="font-size:32px;font-weight:bold;letter-spacing:8px;padding:16px;background:#f7f3e9;text-align:center">
                    ${otp}
                </div>
                <p>This OTP expires in <strong>10 minutes</strong>.</p>
                <p>If you did not request this code, you can ignore this email.</p>
            </div>
        `
            });

            if (result?.error) {
                throw new Error(result.error.message || "Email delivery failed.");
            }

        } catch (emailError) {

            limit.sendCount = previousSendCount;
            limit.lastSentAt = previousLastSentAt;

            await limit.save();

            throw emailError;
        }

        let savedOtp = await EmailOtp.findOne({
            key: `otp:${email}`,
            type: "otp"
        });

        if (!savedOtp) {
            savedOtp = new EmailOtp({
                key: `otp:${email}`,
                type: "otp",
                email
            });
        }

        savedOtp.otpHash = hashOtp(email, otp);
        savedOtp.attempts = 0;
        savedOtp.sendCount = limit.sendCount;
        savedOtp.windowStartedAt = limit.windowStartedAt;
        savedOtp.lastSentAt = new Date(now);
        savedOtp.expiresAt = new Date(now + OTP_EXPIRY_MS);

        await savedOtp.save();

        // A new OTP invalidates older verification tokens.
        await EmailOtp.deleteMany({
            type: "verification",
            email
        });

        return res.json({
            success: true,
            message: "OTP email sent. Please check your inbox."
        });

    } catch (error) {
        console.error("Email OTP send failed:", error.message);

        return res.status(500).json({
            success: false,
            message: "Could not send OTP email. Please try again later."
        });
    }
});


// VERIFY OTP
app.post("/api/email-otp/verify", async (req, res) => {
    try {
        const email = normalizeEmail(req.body.email);

        const otp = typeof req.body.otp === "string"
            ? req.body.otp.trim()
            : "";

        if (
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
            !/^\d{6}$/.test(otp)
        ) {
            return res.status(400).json({
                success: false,
                message: "Enter a valid email address and 6-digit OTP."
            });
        }

        const savedOtp = await EmailOtp.findOne({
            key: `otp:${email}`,
            type: "otp"
        });

        if (!savedOtp) {
            return res.status(400).json({
                success: false,
                message: "OTP not found or already used. Please request a new OTP."
            });
        }

        if (Date.now() > new Date(savedOtp.expiresAt).getTime()) {
            await EmailOtp.deleteOne({ _id: savedOtp._id });

            return res.status(400).json({
                success: false,
                message: "OTP expired. Please request a new one."
            });
        }

        if (savedOtp.attempts >= OTP_MAX_ATTEMPTS) {
            await EmailOtp.deleteOne({ _id: savedOtp._id });

            return res.status(429).json({
                success: false,
                message: "Too many incorrect attempts. Please request a new OTP."
            });
        }

        if (hashOtp(email, otp) !== savedOtp.otpHash) {
            savedOtp.attempts++;

            if (savedOtp.attempts >= OTP_MAX_ATTEMPTS) {
                await EmailOtp.deleteOne({ _id: savedOtp._id });

                return res.status(429).json({
                    success: false,
                    message: "Too many incorrect attempts. Please request a new OTP."
                });
            }

            await savedOtp.save();

            return res.status(400).json({
                success: false,
                message: `Incorrect OTP. ${OTP_MAX_ATTEMPTS - savedOtp.attempts} attempt(s) remaining.`
            });
        }

        // OTP is single-use.
        await EmailOtp.deleteOne({ _id: savedOtp._id });

        const verificationToken = crypto.randomBytes(32).toString("hex");
        const now = Date.now();

        await EmailOtp.create({
            key: `verification:${hashVerificationToken(verificationToken)}`,
            type: "verification",
            email,
            otpHash: hashVerificationToken(verificationToken),
            attempts: 0,
            sendCount: 0,
            windowStartedAt: new Date(now),
            lastSentAt: new Date(now),
            expiresAt: new Date(now + VERIFICATION_TOKEN_MS)
        });

        return res.json({
            success: true,
            message: "Email verified successfully.",
            verificationToken
        });

    } catch (error) {
        console.error("Email OTP verification failed:", error.message);

        return res.status(500).json({
            success: false,
            message: "Could not verify OTP. Please try again."
        });
    }
});

// ===============================
// EMAIL OTP VERIFICATION end
// ===============================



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
            signatureConsent,
            emailVerificationToken
        } = req.body;

        if (!requestId) {
            return res.status(400).json({
                success: false,
                message: "Request ID required."
            });
        }

        // ===============================
        // Email Verification Validation
        // ===============================

        const verifiedEmail = normalizeEmail(bookingPerson?.email);
        const token = typeof emailVerificationToken === "string"
            ? emailVerificationToken
            : "";

        const verification = await findEmailVerification(
            token,
            verifiedEmail
        );

        if (!verification) {
            return res.status(403).json({
                success: false,
                message: "Please verify your email before submitting the booking."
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


        const session = await mongoose.startSession();

        let tokenConsumed;

        try {
            tokenConsumed = await session.withTransaction(async () => {

                const consumedVerification = await EmailOtp.findOneAndDelete({
                    _id: verification._id,
                    type: "verification",
                    email: verifiedEmail,
                    expiresAt: { $gt: new Date() }
                }, { session });

                if (!consumedVerification) {
                    return false;
                }

                await newBooking.save({ session });

                return true;
            });

        } finally {
            await session.endSession();
        }

        if (!tokenConsumed) {
            return res.status(403).json({
                success: false,
                message: "Email verification expired or already used. Please verify your email again."
            });
        }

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
// Admin Add Booking API
// ===============================

app.post(
    "/api/admin/bookings",
    adminAuth,
    async (req, res) => {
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
                signatureConsent,
                emailVerificationToken
            } = req.body;

            // ===============================
            // Admin Booking Email Verification
            // ===============================

            const verifiedEmail = normalizeEmail(bookingPerson?.email);

            const token =
                typeof emailVerificationToken === "string"
                    ? emailVerificationToken
                    : "";

            const verification = await findEmailVerification(
                token,
                verifiedEmail
            );

            if (!verification) {
                return res.status(403).json({
                    success: false,
                    message: "Please verify the booking person's email before saving."
                });
            }

            // Basic booking validation
            if (
                typeof requestId !== "string" ||
                !requestId.trim() ||
                !bookingPerson?.name?.trim() ||
                !bookingPerson?.phone?.trim() ||
                !bookingPerson?.email?.trim() ||
                !guardian?.name?.trim() ||
                !guardian?.phone?.trim() ||
                !eventLocation?.trim() ||
                !Array.isArray(events) ||
                events.length === 0
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Please provide all required booking details."
                });
            }

            if (
                !["Bride (Girls)", "Groom (Boys)"].includes(eventSide)
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid event side."
                });
            }

            // Validate customer/guardian signature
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

            // Validate and normalize event details
            for (const event of events) {
                if (
                    !event ||
                    typeof event.type !== "string" ||
                    !event.type.trim() ||
                    typeof event.date !== "string" ||
                    !event.date ||
                    !Array.isArray(event.services) ||
                    event.services.length === 0 ||
                    !event.services.every(
                        service =>
                            typeof service === "string" &&
                            service.trim()
                    )
                ) {
                    return res.status(400).json({
                        success: false,
                        message:
                            "Each event needs a type, date, and at least one service."
                    });
                }

                const startTime = event.startTime || "";
                const endDate = event.endDate || "";
                const endTime = event.endTime || "";

                if (
                    typeof startTime !== "string" ||
                    typeof endDate !== "string" ||
                    typeof endTime !== "string"
                ) {
                    return res.status(400).json({
                        success: false,
                        message: "Invalid event date or time."
                    });
                }

                if (startTime && endDate && endTime) {
                    const start = new Date(
                        `${event.date}T${startTime}`
                    );

                    const end = new Date(
                        `${endDate}T${endTime}`
                    );

                    if (
                        Number.isNaN(start.getTime()) ||
                        Number.isNaN(end.getTime()) ||
                        endDate < event.date ||
                        (
                            endDate === event.date &&
                            endTime <= startTime
                        )
                    ) {
                        return res.status(400).json({
                            success: false,
                            message:
                                "End date/time must be after start date/time."
                        });
                    }
                }

                event.type = event.type.trim();
                event.services = event.services.map(
                    service => service.trim()
                );
                event.startTime = startTime;
                event.endDate = endDate;
                event.endTime = endTime;
            }

            // Prepare legacy fields for the existing Admin Panel
            const firstEvent = events[0];

            const allServices = [
                ...new Set(events.flatMap(event => event.services))
            ];

            const newBooking = new Booking({
                requestId: requestId.trim(),

                name: bookingPerson.name.trim(),
                phone: bookingPerson.phone.trim(),
                bookingEmail: bookingPerson.email.trim().toLowerCase(),

                eventType: firstEvent.type,
                date: firstEvent.date,
                location: eventLocation.trim(),
                service: allServices.join(", "),
                message:
                    typeof message === "string" ? message.trim() : "",

                guardian: {
                    isSelf: Boolean(guardian.isSelf),
                    name: guardian.name.trim(),
                    phone: guardian.phone.trim(),
                    email:
                        typeof guardian.email === "string"
                            ? guardian.email.trim().toLowerCase()
                            : ""
                },

                eventSide,
                eventLocation: eventLocation.trim(),
                events,

                signature,
                signatureMode,
                signatureConsent: true,
                signatureConsentAt: new Date()
            });

            const session = await mongoose.startSession();

            let tokenConsumed;

            try {
                tokenConsumed = await session.withTransaction(async () => {

                    const consumedVerification = await EmailOtp.findOneAndDelete({
                        _id: verification._id,
                        type: "verification",
                        email: verifiedEmail,
                        expiresAt: { $gt: new Date() }
                    }, { session });

                    if (!consumedVerification) {
                        return false;
                    }

                    await newBooking.save({ session });

                    return true;
                });

            } finally {
                await session.endSession();
            }

            if (!tokenConsumed) {
                return res.status(403).json({
                    success: false,
                    message: "Email verification expired or already used. Please verify your email again."
                });
            }

            console.log(
                "Admin booking saved:",
                newBooking._id
            );

            console.log(
                "Admin booking signature saved:",
                Boolean(newBooking.signature)
            );

            // Send the existing business notification email
            sendBookingEmail(newBooking).catch(error => {
                console.error(
                    "Admin booking email failed:",
                    error.message
                );
            });

            return res.status(201).json({
                success: true,
                message: "Booking saved successfully!",
                bookingId: newBooking._id
            });

        } catch (error) {
            if (error.code === 11000) {
                return res.status(409).json({
                    success: false,
                    message: "This booking request has already been received."
                });
            }

            console.error("Admin booking save failed:");
            console.error(error.message);

            return res.status(500).json({
                success: false,
                message: "Booking save failed."
            });
        }
    }
);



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