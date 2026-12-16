import { createSocket } from "node:dgram";
import { createConnection } from "node:net";
import { expect, it } from "vitest";

it("blocks requests and socket connections in the unit suite", async () => {
  const blocked = "Unit tests cannot make network requests";

  await expect(fetch("http://127.0.0.1:1")).rejects.toThrow(blocked);
  expect(() => createConnection(1, "127.0.0.1")).toThrow(blocked);

  const datagram = createSocket("udp4");
  try {
    expect(() => datagram.send("test", 1, "127.0.0.1")).toThrow(blocked);
  } finally {
    datagram.close();
  }
});
