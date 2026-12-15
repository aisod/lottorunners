import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { parseEnv } from "node:util";
import { brevoSmtp } from "./brevo-smtp.mjs";

// Accept one plain mailbox per field. Never trim away a trailing line break.
function isMailbox(address) {
  return /^[a-z0-9._%+-]+@[a-z0-9.-]+$/i.test(address);
}

export async function sendTestMail(
  to,
  file = ".env.local",
  { read = readFile, open, upgrade } = {},
) {
  if (!to) return "missing";
  if (!isMailbox(to)) return "rejected";
  let env;
  try {
    // Node's parseEnv drops bare CRs, including those inside quoted sender addresses.
    const source = await read(file, "utf8");
    env = parseEnv(source.replace(/\r\n?/g, "\n"));
  } catch (error) {
    return error.code === "ENOENT" ? "missing" : "rejected";
  }

  const from = env.BREVO_SENDER || to;
  if (!isMailbox(from)) return "rejected";
  const login = env.BREVO_SMTP_LOGIN?.trim();
  const key = env.BREVO_SMTP_KEY?.trim();
  if (!login || !key) return "missing";

  try {
    // Never retry a send. The connection could drop after the server queues the message.
    const result = await brevoSmtp(login, key, { open, upgrade }, async (command) => {
      await command("MAIL FROM:<" + from + ">", 250);
      await command("RCPT TO:<" + to + ">", 250, 251);
      await command("DATA", 354);
      const message = [
        "From: <" + from + ">",
        "To: <" + to + ">",
        "Date: " + new Date().toUTCString(),
        "Subject: Lotto Runners test email",
        "Content-Type: text/plain; charset=us-ascii",
        "",
        "This is a test email from Lotto Runners.",
        ".",
      ].join("\r\n");
      await command(message, 250);
    });
    if (result.accepted) return "sent";
    return result.code ? "rejected " + result.code : "rejected";
  } catch {
    return "rejected";
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const status = await sendTestMail(process.argv[2], process.argv[3]);
  console.log(status);
  if (status !== "sent") process.exitCode = 1;
}
