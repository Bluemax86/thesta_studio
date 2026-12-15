"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendQueuedMail = void 0;
const firestore_1 = require("firebase-functions/v2/firestore");
const admin = __importStar(require("firebase-admin"));
const nodemailer_1 = __importDefault(require("nodemailer"));
if (admin.apps.length === 0) {
    admin.initializeApp();
}
function createTransporter() {
    var _a, _b, _c;
    const connectionUri = (_a = process.env.SMTP_CONNECTION_URI) === null || _a === void 0 ? void 0 : _a.trim();
    if (connectionUri) {
        return nodemailer_1.default.createTransport(connectionUri);
    }
    const host = (_b = process.env.SMTP_HOST) === null || _b === void 0 ? void 0 : _b.trim();
    const user = (_c = process.env.SMTP_USER) === null || _c === void 0 ? void 0 : _c.trim();
    const pass = process.env.SMTP_PASS;
    if (!host || !user || !pass) {
        throw new Error("Email transport is not configured. Set SMTP_CONNECTION_URI or SMTP_HOST, SMTP_USER, and SMTP_PASS in functions/.env.");
    }
    const port = Number(process.env.SMTP_PORT || "587");
    const secure = process.env.SMTP_SECURE
        ? process.env.SMTP_SECURE === "true"
        : port === 465;
    return nodemailer_1.default.createTransport({
        host,
        port,
        secure,
        auth: { user, pass },
    });
}
/**
 * Replaces the deprecated "Trigger Email from Firestore" Firebase Extension.
 * Listens for new documents in the `mail` collection and sends them via SMTP.
 */
exports.sendQueuedMail = (0, firestore_1.onDocumentCreated)("mail/{mailId}", async (event) => {
    var _a, _b;
    const snapshot = event.data;
    if (!snapshot) {
        console.log("No mail document snapshot present. Exiting.");
        return;
    }
    const data = snapshot.data();
    if (!data || !data.to || !data.message) {
        console.error(`Mail document ${snapshot.id} is missing required "to" or "message" fields.`);
        await snapshot.ref.set({
            delivery: {
                state: "ERROR",
                endTime: admin.firestore.FieldValue.serverTimestamp(),
                error: 'Mail document missing required "to" or "message" fields.',
            },
        }, { merge: true });
        return;
    }
    const fromAddress = data.from || ((_a = process.env.MAIL_FROM) === null || _a === void 0 ? void 0 : _a.trim()) || ((_b = process.env.SMTP_USER) === null || _b === void 0 ? void 0 : _b.trim());
    if (!fromAddress) {
        console.error(`Mail document ${snapshot.id} has no sender address (MAIL_FROM or document "from").`);
        await snapshot.ref.set({
            delivery: {
                state: "ERROR",
                endTime: admin.firestore.FieldValue.serverTimestamp(),
                error: "No sender address configured (set MAIL_FROM in functions/.env).",
            },
        }, { merge: true });
        return;
    }
    try {
        const transporter = createTransporter();
        const info = await transporter.sendMail({
            from: fromAddress,
            to: data.to,
            cc: data.cc,
            bcc: data.bcc,
            replyTo: data.replyTo,
            subject: data.message.subject || "",
            text: data.message.text,
            html: data.message.html,
        });
        await snapshot.ref.set({
            delivery: {
                state: "SUCCESS",
                endTime: admin.firestore.FieldValue.serverTimestamp(),
                info: {
                    messageId: info.messageId,
                    accepted: info.accepted,
                    rejected: info.rejected,
                },
            },
        }, { merge: true });
        console.log(`Mail ${snapshot.id} sent successfully (${info.messageId}).`);
    }
    catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error(`Failed to send mail ${snapshot.id}:`, error);
        await snapshot.ref.set({
            delivery: {
                state: "ERROR",
                endTime: admin.firestore.FieldValue.serverTimestamp(),
                error: message,
            },
        }, { merge: true });
    }
});
//# sourceMappingURL=mail.js.map