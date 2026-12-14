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

function fakes(source: string) {
  const raw = new FakeSocket(["250-test\r\n250-STARTTLS\r\n250 OK", "220 ready"]);
  const tls = new FakeSocket(["250 AUTH LOGIN", "334 login", "334 key", "235 OK", "221 bye"]);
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
