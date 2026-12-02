import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const privateIpv4Ranges: Array<[number, number, number, number]> = [
  [0, 0, 0, 0],
  [10, 0, 0, 0],
  [100, 64, 0, 0],
  [127, 0, 0, 0],
  [169, 254, 0, 0],
  [172, 16, 0, 0],
  [192, 0, 0, 0],
  [192, 0, 2, 0],
  [192, 88, 99, 0],
  [192, 168, 0, 0],
  [198, 18, 0, 0],
  [198, 51, 100, 0],
  [203, 0, 113, 0],
  [224, 0, 0, 0],
  [240, 0, 0, 0],
];

const privateIpv4Masks = [8, 8, 10, 8, 16, 12, 24, 24, 24, 16, 15, 24, 24, 4, 4];

function ipv4IsUnsafe(address: string) {
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part))) {
    return true;
  }

  const value =
    (((parts[0]! << 24) >>> 0) |
      (parts[1]! << 16) |
      (parts[2]! << 8) |
      parts[3]!) >>>
    0;

  return privateIpv4Ranges.some((range, index) => {
    const network =
      (((range[0] << 24) >>> 0) |
        (range[1] << 16) |
        (range[2] << 8) |
        range[3]) >>>
      0;
    const mask = privateIpv4Masks[index]!;
    const maskValue = mask === 0 ? 0 : (0xffffffff << (32 - mask)) >>> 0;
    return (value & maskValue) === (network & maskValue);
  });
}

function ipv6IsUnsafe(address: string) {
  const normalized = address.toLowerCase();

  // Only globally routable unicast IPv6 addresses are accepted. This excludes
  // loopback, link-local, unique-local, mapped IPv4, multicast and reserved
  // ranges before the server makes an outbound request.
  return (
    !/^[23]/.test(normalized) ||
    normalized.startsWith("2001:db8:") ||
    normalized.startsWith("2001:0:") ||
    normalized.startsWith("2001:2:") ||
    normalized.startsWith("2001:10:") ||
    normalized.startsWith("2001:20:")
  );
}

export function ipIsUnsafe(address: string) {
  const version = isIP(address);
  if (version === 4) return ipv4IsUnsafe(address);
  if (version === 6) return ipv6IsUnsafe(address);
  return true;
}

export async function validatePublicHttpUrl(raw: string) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("نشانی معتبر نیست.");
  }

  if (
    (url.protocol !== "http:" && url.protocol !== "https:") ||
    url.username ||
    url.password ||
    url.hash ||
    !url.hostname
  ) {
    throw new Error(
      "فقط نشانی HTTP یا HTTPS عمومی و بدون اطلاعات ورود پذیرفته می‌شود.",
    );
  }

  const host = url.hostname
    .toLowerCase()
    .replace(/\.$/, "")
    .replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".test") ||
    host.endsWith(".invalid")
  ) {
    throw new Error("نشانی‌های محلی برای این اتصال مجاز نیستند.");
  }

  if (isIP(host)) {
    if (ipIsUnsafe(host)) {
      throw new Error("نشانی شبکهٔ خصوصی یا رزروشده برای اتصال مجاز نیست.");
    }
  } else {
    let addresses: Array<{ address: string }>;
    try {
      addresses = await lookup(host, { all: true, verbatim: true });
    } catch {
      throw new Error("نام میزبان قابل بررسی نیست.");
    }

    if (
      !addresses.length ||
      addresses.some(({ address }) => ipIsUnsafe(address))
    ) {
      throw new Error("نام میزبان به نشانی عمومی امن اشاره نمی‌کند.");
    }
  }

  return url;
}
