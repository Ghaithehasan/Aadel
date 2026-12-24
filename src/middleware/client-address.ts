import { BlockList, isIPv6 } from "node:net";

// Addresses that can only be Replit's own proxies, never a visitor on the internet.
const internal = new BlockList();
for (const [network, prefix] of [["127.0.0.0", 8], ["10.0.0.0", 8], ["172.16.0.0", 12], ["192.168.0.0", 16], ["169.254.0.0", 16]] as const) {
  internal.addSubnet(network, prefix, "ipv4");
}
internal.addAddress("::1", "ipv6");
internal.addSubnet("fc00::", 7, "ipv6");
internal.addSubnet("fe80::", 10, "ipv6");

/**
 * Express "trust proxy" rule. The direct peer is always Replit's HTTPS proxy. Further hops are skipped only while they
 * are internal, so req.ip is the visitor however many proxies there are, and a forged X-Forwarded-For entry is ignored.
 */
export const trustProxy = (address: string, hop: number) =>
  hop === 0 || internal.check(address, isIPv6(address) ? "ipv6" : "ipv4");
