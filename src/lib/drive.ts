import { google } from "googleapis";
import { Readable } from "stream";

// Acts as one shared Google account via a refresh token from a one-time OAuth
// approval -- never a per-request user login. Drive is a filing mirror,
// not the source of truth; every function here fails silently
// (logs, never throws) so a Drive hiccup never blocks the actual document
// upload, which always succeeds against the app's own storage first.

function driveClient() {
  const auth = new google.auth.OAuth2(
    process.env.GOOGLE_DRIVE_CLIENT_ID,
    process.env.GOOGLE_DRIVE_CLIENT_SECRET,
  );
  auth.setCredentials({ refresh_token: process.env.GOOGLE_DRIVE_REFRESH_TOKEN });
  return google.drive({ version: "v3", auth });
}

// Accepts either a raw folder ID or any of Google's folder URL formats.
export function extractFolderId(link: string): string | null {
  const trimmed = link.trim();
  const match = trimmed.match(/[-\w]{25,}/);
  return match ? match[0] : null;
}

async function findOrCreateSubfolder(parentId: string, name: string): Promise<string> {
  const drive = driveClient();
  const escaped = name.replace(/'/g, "\\'");
  // supportsAllDrives + includeItemsFromAllDrives are required for the API to
  // see anything at all inside a Shared Drive -- without them it behaves as
  // if the folder doesn't exist, even with correct access (a 404, not a 403).
  const { data: existing } = await drive.files.list({
    q: `'${parentId}' in parents and name = '${escaped}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
    fields: "files(id)",
    supportsAllDrives: true,
    includeItemsFromAllDrives: true,
    corpora: "allDrives",
  });
  if (existing.files?.[0]?.id) return existing.files[0].id;

  const { data: created } = await drive.files.create({
    requestBody: {
      name,
      mimeType: "application/vnd.google-apps.folder",
      parents: [parentId],
    },
    fields: "id",
    supportsAllDrives: true,
  });
  if (!created.id) throw new Error("Drive did not return a folder ID.");
  return created.id;
}

export async function mirrorDocumentToDrive(opts: {
  branchDriveLink: string;
  existingSubfolderId: string | null;
  paymentCode: string;
  paymentDescription: string;
  filename: string;
  mimeType: string;
  buffer: Buffer;
}): Promise<string | null> {
  try {
    let subfolderId = opts.existingSubfolderId;
    if (!subfolderId) {
      const parentId = extractFolderId(opts.branchDriveLink);
      if (!parentId) return null;
      const folderName = opts.paymentDescription
        ? `${opts.paymentCode} — ${opts.paymentDescription}`
        : opts.paymentCode;
      subfolderId = await findOrCreateSubfolder(parentId, folderName);
    }

    const drive = driveClient();
    await drive.files.create({
      requestBody: { name: opts.filename, parents: [subfolderId] },
      media: { mimeType: opts.mimeType, body: Readable.from(opts.buffer) },
      fields: "id",
      supportsAllDrives: true,
    });

    return subfolderId;
  } catch (err) {
    console.error("Failed to mirror document to Drive:", err);
    return opts.existingSubfolderId;
  }
}
