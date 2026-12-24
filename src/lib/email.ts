import nodemailer from "nodemailer";

const SENDER_ADDRESS = process.env.GMAIL_SENDER_ADDRESS;
const SENDER_NAME = process.env.GMAIL_SENDER_NAME ?? "Procurement Tracker";

let transporter: ReturnType<typeof nodemailer.createTransport> | null = null;

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: SENDER_ADDRESS,
        pass: process.env.GMAIL_APP_PASSWORD,
      },
    });
  }
  return transporter;
}

// A notification failing to send should never break the payment action that
// triggered it -- the DB change already happened, so this only ever logs.
export async function sendEmail({
  to,
  subject,
  html,
}: {
  to: string | (string | null | undefined)[];
  subject: string;
  html: string;
}) {
  const recipients = (Array.isArray(to) ? to : [to]).filter((r): r is string => !!r);
  if (!recipients.length || !SENDER_ADDRESS) return;

  try {
    await getTransporter().sendMail({
      from: `"${SENDER_NAME}" <${SENDER_ADDRESS}>`,
      to: recipients.join(", "),
      subject,
      html,
    });
  } catch (err) {
    console.error("Failed to send notification email:", err);
  }
}
