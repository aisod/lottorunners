import { EventEmitter } from "node:events";
import { describe, expect, it, vi } from "vitest";

type Http = (url: string, options: RequestInit) => Promise<Response>;
type Check = (
  file: string | undefined,
  io: {
    read: (file: string) => Promise<string>;
    fetch: Http;
    open: (options: object) => FakeSocket;
    upgrade: (options: object) => FakeSocket;
  },
) => Promise<string[]>;

const { checkKeys } = await vi.importActual<{ checkKeys: Check }>("../../scripts/check-keys.mjs");
type SendTestMail = (
  to: string | undefined,
  file: string | undefined,
  io: ReturnType<typeof fakes>,
) => Promise<string>;
const { sendTestMail } = await vi.importActual<{ sendTestMail: SendTestMail }>(
  "../../scripts/send-test-mail.mjs",
);

class FakeSocket extends EventEmitter {
  commands: string[] = [];
  destroy = vi.fn();

  constructor(private replies: string[]) {
    super();
  }

  write(command: string) {
    this.commands.push(command);
    const line = this.replies.shift();
    if (!line) throw new Error("Unexpected SMTP command");
    this.emit("data", Buffer.from(line.slice(0, 5)));
    this.emit("data", Buffer.from(line.slice(5) + "\r\n"));
  }
}

function fakes(source: string, delivery: string[] = []) {
  const raw = new FakeSocket(["250-test\r\n250-STARTTLS\r\n250 OK", "220 ready"]);
  const tls = new FakeSocket([
    "250 AUTH LOGIN",
    "334 login",
    "334 key",
    "235 OK",
    ...delivery,
    "221 bye",
  ]);
  const open = vi.fn(() => {
    queueMicrotask(() => raw.emit("data", Buffer.from("220 hello\r\n")));
    return raw;
  });
  const upgrade = vi.fn(() => tls);
  const read = vi.fn(async () => source);
  const fetch = vi.fn<Http>(async (url) => {
    if (url.includes("autocomplete")) {
      return Response.json({ suggestions: [{ placePrediction: { placeId: "place" } }] });
    }
    if (url.includes("geocode")) return Response.json({ status: "OK" });
    if (url.includes("computeRoutes")) return Response.json({ routes: [{ distanceMeters: 500 }] });
    const data = { authorization: { access_token: "synthetic" } };
    const payload = Buffer.from(JSON.stringify({ data })).toString("base64url");
    return Response.json({ token: "a." + payload + ".b" });
  });
  return { raw, tls, open, upgrade, read, fetch };
}

const google = "GOOGLE_MAPS_SERVER_KEY=synthetic";
const smtp = "BREVO_SMTP_LOGIN=example\nBREVO_SMTP_KEY=synthetic";
const pay = "PAYTODAY_SHOP_HANDLE=demo\nPAYTODAY_SHOP_KEY='synthetic'";
const missing = ["Google: missing", "Brevo: missing", "PayToday: missing"];

describe("offline service checks", () => {
  it("skips absent or incomplete settings, including a missing default file", async () => {
    const io = fakes("BREVO_SMTP_LOGIN=example\nPAYTODAY_SHOP_KEY=synthetic");
    io.read.mockRejectedValueOnce({ code: "ENOENT" });
    expect(await checkKeys(undefined, io)).toEqual(missing);
    expect(io.read).toHaveBeenCalledWith(".env.local", "utf8");
    expect(await checkKeys("fixture", io)).toEqual(missing);
    expect(io.read).toHaveBeenCalledWith("fixture", "utf8");
    expect(io.fetch).not.toHaveBeenCalled();
    expect(io.open).not.toHaveBeenCalled();
  });

  it("checks all three Maps APIs, SMTP over TLS and only PayToday access", async () => {
    const io = fakes([google, smtp, pay].join("\n"));
    expect(await checkKeys("fixture", io)).toEqual([
      "Google: works",
      "Brevo: works",
      "PayToday: works",
    ]);
    expect(io.fetch.mock.calls.map(([url]) => new URL(url).pathname)).toEqual([
      "/v1/places:autocomplete",
      "/maps/api/geocode/json",
      "/directions/v2:computeRoutes",
      "/web/configuration/intent/",
    ]);
    const [url, init] = io.fetch.mock.calls[3];
    expect(url).toBe("https://admin.today.com.na/web/configuration/intent/");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      handle: "demo",
      key: "synthetic",
      v: "12.12.2024",
    });
    expect(io.fetch.mock.calls.every(([, options]) => options.redirect === "manual")).toBe(true);
    expect(io.open).toHaveBeenCalledWith({ host: "smtp-relay.brevo.com", port: 587 });
    expect(io.upgrade).toHaveBeenCalledWith({
      socket: io.raw,
      servername: "smtp-relay.brevo.com",
      rejectUnauthorized: true,
    });
    expect(io.raw.commands).toEqual(["EHLO localhost\r\n", "STARTTLS\r\n"]);
    expect(io.tls.commands).toEqual([
      "EHLO localhost\r\n",
      "AUTH LOGIN\r\n",
      Buffer.from("example").toString("base64") + "\r\n",
      Buffer.from("synthetic").toString("base64") + "\r\n",
      "QUIT\r\n",
    ]);
    expect(io.tls.destroy).toHaveBeenCalledOnce();
  });

  it("retries only the interrupted request and reconnects SMTP once", async () => {
    const io = fakes([google, smtp].join("\n"));
    io.fetch.mockRejectedValueOnce(new Error("network"));
    io.open.mockImplementationOnce(() => {
      const closed = new FakeSocket([]);
      queueMicrotask(() => closed.emit("close"));
      return closed;
    });
    expect(await checkKeys("fixture", io)).toEqual([
      "Google: works",
      "Brevo: works",
      "PayToday: missing",
    ]);
    expect(io.fetch).toHaveBeenCalledTimes(4);
    expect(io.fetch.mock.calls[3][0]).toEqual(io.fetch.mock.calls[0][0]);
    expect(io.open).toHaveBeenCalledTimes(2);
  });

  it("redacts network errors and stops after two attempts", async () => {
    const io = fakes(pay);
    io.fetch.mockRejectedValue(new Error("synthetic private URL"));
    expect(await checkKeys("fixture", io)).toEqual([
      "Google: missing",
      "Brevo: missing",
      "PayToday: fails",
    ]);
    expect(io.fetch).toHaveBeenCalledTimes(2);
  });

  it("does not retry provider rejections or accept HTTP 200 without an access token", async () => {
    const io = fakes([google, smtp, pay].join("\n"));
    io.fetch.mockResolvedValueOnce(new Response("private", { status: 403 }));
    io.fetch.mockResolvedValueOnce(Response.json({ status: "REQUEST_DENIED" }));
    io.fetch.mockResolvedValueOnce(Response.json({ routes: [{ distanceMeters: 20 }] }));
    io.fetch.mockResolvedValueOnce(new Response("a.e30.b"));
    const denied = new FakeSocket([
      "250 AUTH LOGIN",
      "334 login",
      "334 key",
      "535 denied",
      "221 bye",
    ]);
    io.upgrade.mockReturnValueOnce(denied);
    expect(await checkKeys("fixture", io)).toEqual([
      "Google: fails",
      "Brevo: fails",
      "PayToday: fails",
    ]);
    expect(io.fetch).toHaveBeenCalledTimes(4);
    expect(io.open).toHaveBeenCalledOnce();
    expect(denied.commands.at(-1)).toBe("QUIT\r\n");
  });

  it("never attempts AUTH without STARTTLS", async () => {
    const io = fakes(smtp);
    const raw = new FakeSocket(["250 AUTH LOGIN"]);
    io.open.mockImplementationOnce(() => {
      queueMicrotask(() => raw.emit("data", Buffer.from("220 hi\r\n")));
      return raw;
    });
    expect(await checkKeys("fixture", io)).toEqual([
      "Google: missing",
      "Brevo: fails",
      "PayToday: missing",
    ]);
    expect(io.upgrade).not.toHaveBeenCalled();
    expect(raw.commands).toEqual(["EHLO localhost\r\n"]);
  });
});

describe("offline Brevo test mail", () => {
  const to = "inbox+test@example.com";
  const accepted = ["250 sender", "250 recipient", "354 continue", "250 queued"];

  it("sends one plain-text message to self over STARTTLS with the default file", async () => {
    const io = fakes(smtp + "\nBREVO_SENDER=", accepted);
    expect(await sendTestMail(to, undefined, io)).toBe("sent");
    expect(io.read).toHaveBeenCalledWith(".env.local", "utf8");
    expect(io.open).toHaveBeenCalledWith({ host: "smtp-relay.brevo.com", port: 587 });
    expect(io.raw.commands).toEqual(["EHLO localhost\r\n", "STARTTLS\r\n"]);
    expect(io.tls.commands.slice(4)).toEqual([
      "MAIL FROM:<" + to + ">\r\n",
      "RCPT TO:<" + to + ">\r\n",
      "DATA\r\n",
      expect.stringContaining("From: <" + to + ">\r\nTo: <" + to + ">\r\n"),
      "QUIT\r\n",
    ]);
    const message = io.tls.commands[7];
    expect(message).toContain("Subject: Lotto Runners test email\r\n");
    expect(message).toMatch(
      /Content-Type: text\/plain; charset=us-ascii\r\n\r\n[^\r\n]+\r\n\.\r\n$/,
    );
    expect(message).not.toContain("synthetic");
    expect(io.open).toHaveBeenCalledOnce();
    expect(io.tls.destroy).toHaveBeenCalledOnce();
    expect(io.raw.destroy).toHaveBeenCalledOnce();
  });

  it("uses the selected file and sender in the envelope and header", async () => {
    const io = fakes(smtp + "\nBREVO_SENDER=sender@example.org", accepted);
    expect(await sendTestMail(to, "fixture", io)).toBe("sent");
    expect(io.read).toHaveBeenCalledWith("fixture", "utf8");
    expect(io.tls.commands[4]).toBe("MAIL FROM:<sender@example.org>\r\n");
    expect(io.tls.commands[5]).toBe("RCPT TO:<" + to + ">\r\n");
    expect(io.tls.commands[7]).toContain("From: <sender@example.org>\r\n");
  });

  it("does not connect for missing input", async () => {
    const io = fakes("BREVO_SMTP_LOGIN=example");
    expect(await sendTestMail(undefined, undefined, io)).toBe("missing");
    expect(io.read).not.toHaveBeenCalled();
    io.read.mockRejectedValueOnce({ code: "ENOENT" });
    expect(await sendTestMail(to, undefined, io)).toBe("missing");
    expect(await sendTestMail(to, "fixture", io)).toBe("missing");
    expect(io.open).not.toHaveBeenCalled();
  });

  it.each(["\r", "\n", "\r\nBcc: other@example.com"])(
    "rejects line breaks in either address before connecting (%j)",
    async (suffix) => {
      const io = fakes(smtp + '\nBREVO_SENDER="' + to + suffix + '"');
      expect(await sendTestMail(to + suffix, "fixture", io)).toBe("rejected");
      expect(await sendTestMail(to, "fixture", io)).toBe("rejected");
      expect(io.open).not.toHaveBeenCalled();
    },
  );

  it.each([
    [0, 550],
    [1, 553],
    [2, 451],
    [3, 554],
  ])("stops at delivery step %i and reports only the status code", async (step, code) => {
    const io = fakes(smtp, [...accepted.slice(0, step), code + " synthetic private text"]);
    expect(await sendTestMail(to, "fixture", io)).toBe("rejected " + code);
    expect(io.tls.commands).toHaveLength(4 + step + 2);
    expect(io.tls.commands.at(-1)).toBe("QUIT\r\n");
    expect(io.open).toHaveBeenCalledOnce();
  });

  it("never submits mail on failed authentication", async () => {
    const io = fakes(smtp);
    const denied = new FakeSocket(["250 OK", "334 login", "334 key", "535 private", "221 bye"]);
    io.upgrade.mockReturnValueOnce(denied);
    expect(await sendTestMail(to, "fixture", io)).toBe("rejected 535");
    expect(denied.commands.slice(4)).toEqual(["QUIT\r\n"]);
  });

  it.each([7, 8])("never retries on disconnect at command %i", async (index) => {
    const io = fakes(smtp, accepted);
    const write = io.tls.write.bind(io.tls);
    vi.spyOn(io.tls, "write").mockImplementation((line) => {
      if (io.tls.commands.length === index) io.tls.emit("close");
      else write(line);
    });
    expect(await sendTestMail(to, "fixture", io)).toBe(index === 7 ? "rejected" : "sent");
    expect(io.open).toHaveBeenCalledOnce();
    expect(io.tls.destroy).toHaveBeenCalledOnce();
  });
});
