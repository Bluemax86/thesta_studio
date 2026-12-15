import { onDocumentCreated } from "firebase-functions/v2/firestore";
import * as admin from "firebase-admin";
import nodemailer, { type Transporter } from "nodemailer";

if (admin.apps.length === 0) {
  admin.initializeApp();
}

interface MailMessage {
  subject?: string;
  text?: string;
  html?: string;
}

interface MailDocument {
  to?: string | string[];
  cc?: string | string[];
  bcc?: string | string[];
  from?: string;
  replyTo?: string;
  message?: MailMessage;
}

function createTransporter(): Transporter {
  const connectionUri = process.env.SMTP_CONNECTION_URI?.trim();
  if (connectionUri) {
    return nodemailer.createTransport(connectionUri);
  }

  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    throw new Error(
      "Email transport is not configured. Set SMTP_CONNECTION_URI or SMTP_HOST, SMTP_USER, and SMTP_PASS in functions/.env."
    );
  }

  const port = Number(process.env.SMTP_PORT || "587");
  const secure = process.env.SMTP_SECURE
    ? process.env.SMTP_SECURE === "true"
    : port === 465;

  return nodemailer.createTransport({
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
export const sendQueuedMail = onDocumentCreated("mail/{mailId}", async (event) => {
  const snapshot = event.data;
  if (!snapshot) {
    console.log("No mail document snapshot present. Exiting.");
    return;
  }

  const data = snapshot.data() as MailDocument | undefined;
  if (!data || !data.to || !data.message) {
    console.error(`Mail document ${snapshot.id} is missing required "to" or "message" fields.`);
    await snapshot.ref.set(
      {
        delivery: {
          state: "ERROR",
          endTime: admin.firestore.FieldValue.serverTimestamp(),
          error: 'Mail document missing required "to" or "message" fields.',
        },
      },
      { merge: true }
    );
    return;
  }

  const fromAddress = data.from || process.env.MAIL_FROM?.trim() || process.env.SMTP_USER?.trim();
  if (!fromAddress) {
    console.error(`Mail document ${snapshot.id} has no sender address (MAIL_FROM or document "from").`);
    await snapshot.ref.set(
      {
        delivery: {
          state: "ERROR",
          endTime: admin.firestore.FieldValue.serverTimestamp(),
          error: "No sender address configured (set MAIL_FROM in functions/.env).",
        },
      },
      { merge: true }
    );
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

    await snapshot.ref.set(
      {
        delivery: {
          state: "SUCCESS",
          endTime: admin.firestore.FieldValue.serverTimestamp(),
          info: {
            messageId: info.messageId,
            accepted: info.accepted,
            rejected: info.rejected,
          },
        },
      },
      { merge: true }
    );
    console.log(`Mail ${snapshot.id} sent successfully (${info.messageId}).`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Failed to send mail ${snapshot.id}:`, error);
    await snapshot.ref.set(
      {
        delivery: {
          state: "ERROR",
          endTime: admin.firestore.FieldValue.serverTimestamp(),
          error: message,
        },
      },
      { merge: true }
    );
  }
});
