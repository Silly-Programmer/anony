import { isIPv4, isIPv6 } from "node:net";

/**
 * The value used to count or hash a client address. IPv4 is kept whole. IPv6 is cut to its /64,
 * because one home connection usually owns a whole /64 and could otherwise rotate through it.
 */
export function ipKey(address: string): string {
  const plain = address.split("%")[0]!.toLowerCase();
  if (isIPv4(plain)) return plain;
  if (!isIPv6(plain)) return "unknown";
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(plain);
  if (mapped) return mapped[1]!;

  // Expand "::" so the first four groups can be read.
  const [head = "", tail] = plain.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  // A trailing dotted IPv4 part takes the space of two groups.
  const rightSize = right.length + (right.at(-1)?.includes(".") ? 1 : 0);
  const zeros = tail === undefined ? 0 : 8 - left.length - rightSize;
  const groups = [...left, ...Array<string>(zeros).fill("0"), ...right];
  const prefix = groups.slice(0, 4).map((group) => parseInt(group, 16).toString(16));
  return `${prefix.join(":")}::/64`;
}
