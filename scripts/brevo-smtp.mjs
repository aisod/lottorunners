import { connect } from "node:net";
import { connect as startTls } from "node:tls";

// Wait for the last line of a potentially fragmented, multiline SMTP reply.
function reply(socket, command) {
  return new Promise((resolve, reject) => {
    let text = "";
    const timer = setTimeout(failed, 10_000);
    function cleanup() {
      clearTimeout(timer);
      socket.off("data", receive);
      socket.off("error", failed);
      socket.off("close", failed);
    }
    function failed() {
      cleanup();
      reject(new Error("SMTP connection failed"));
    }
    function receive(chunk) {
      text += chunk.toString("ascii");
      const final = /(?:^|\r\n)(\d{3})(?: [^\r\n]*)?\r\n$/.exec(text);
      if (final) {
        cleanup();
        resolve({ code: Number(final[1]), text });
      }
    }
    socket.on("data", receive);
    socket.once("error", failed);
    socket.once("close", failed);
    if (command) {
      try {
        socket.write(command + "\r\n");
      } catch {
        failed();
      }
    }
  });
}

class SmtpRejection extends Error {
  constructor(code) {
    super("SMTP rejected");
    this.code = code;
  }
}

// Without a delivery callback the key checker stops at authentication.
export async function brevoSmtp(login, key, { open = connect, upgrade = startTls }, deliver) {
  const host = "smtp-relay.brevo.com";
  const raw = open({ host, port: 587 });
  let socket = raw;
  let canQuit = false;
  async function command(line, ...expected) {
    const { code, text } = await reply(socket, line);
    if (!expected.includes(code)) throw new SmtpRejection(code);
    return text;
  }

  try {
    await command(null, 220);
    const hello = await command("EHLO localhost", 250);
    if (!/^250[ -]STARTTLS\s*$/im.test(hello)) throw new SmtpRejection();
    await command("STARTTLS", 220);
    socket = upgrade({ socket: raw, servername: host, rejectUnauthorized: true });
    await command("EHLO localhost", 250);
    await command("AUTH LOGIN", 334);
    await command(Buffer.from(login).toString("base64"), 334);
    await command(Buffer.from(key).toString("base64"), 235);
    await deliver?.(command);
    canQuit = true;
    return { accepted: true };
  } catch (error) {
    if (!(error instanceof SmtpRejection)) throw error;
    canQuit = socket !== raw;
    return { accepted: false, code: error.code };
  } finally {
    // A lost QUIT reply cannot undo an accepted message or change a rejection.
    if (canQuit && !socket.destroyed) await reply(socket, "QUIT").catch(() => {});
    socket.destroy();
    if (raw !== socket) raw.destroy();
  }
}
