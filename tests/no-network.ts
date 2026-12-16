import { Socket as DatagramSocket } from "node:dgram";
import { Socket } from "node:net";

function blockNetwork(): never {
  throw new Error(
    "Unit tests cannot make network requests. Use a mock or an isolated integration test.",
  );
}

globalThis.fetch = async () => blockNetwork();
Socket.prototype.connect = blockNetwork;
DatagramSocket.prototype.connect = blockNetwork;
DatagramSocket.prototype.send = blockNetwork;
