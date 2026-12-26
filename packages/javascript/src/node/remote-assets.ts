// opf#1865: the files a deck names at https addresses, downloaded for an export. A deck can come from anyone, so an address in it is
// untrusted: only https (each redirect too), no credentials in the address, no address inside a private network, a size limit per file
// and per export, and a time limit. The name is resolved once and the connection goes to the address that was checked, so a name that
// changes its answer between the check and the connection (DNS rebinding) reaches nothing private. No cookies or credentials are sent.
import { lookup as dnsLookup } from "node:dns/promises";
import type { IncomingMessage, RequestOptions } from "node:http";
import { request as httpsRequest } from "node:https";
import { BlockList, isIP } from "node:net";

const MEGABYTE = 1024 * 1024;
export const REMOTE_LIMITS = Object.freeze({ image: 32 * MEGABYTE, video: 512 * MEGABYTE, total: 1024 * MEGABYTE, redirects: 5, idle: 20_000, seconds: 300, parallel: 4 });

const reserved = new BlockList();
// IANA special-purpose addresses: this network, private, shared, loopback, link-local, documentation, benchmarking, multicast, reserved.
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4]] as const) reserved.addSubnet(net, bits, "ipv4");
// Inside 2000::/3: protocol assignments (with Teredo), documentation, and 6to4, which carries an IPv4 address.
for (const [net, bits] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]] as const) reserved.addSubnet(net, bits, "ipv6");
const globalUnicast = new BlockList();
globalUnicast.addSubnet("2000::", 3, "ipv6");

/** Whether an IP address is on the public internet. An IPv6 address outside 2000::/3 (loopback, local, IPv4-mapped, NAT64) is not. */
export function isPublicAddress(address: string): boolean {
	const family = isIP(address);
	if (family === 4) return !reserved.check(address, "ipv4");
	return family === 6 && globalUnicast.check(address, "ipv6") && !reserved.check(address, "ipv6");
}

/** Why a file at an address was not used, as the end of the sentence "... was not read: ". */
export class RemoteAssetError extends Error {}

export interface RemoteOptions {
	maxBytes: number;
	signal?: AbortSignal;
	/** For tests: how a name is resolved, which addresses are reached and what sends the request. */
	resolve?: (host: string) => Promise<string[]>;
	allowed?: (address: string) => boolean;
	request?: (url: URL, options: RequestOptions, callback: (response: IncomingMessage) => void) => ReturnType<typeof httpsRequest>;
	idle?: number;
}

const resolveName = async (host: string) => (await dnsLookup(host, { all: true, verbatim: true })).map((entry) => entry.address);

function checkedUrl(source: string, base?: URL): URL {
	let url: URL;
	try {
		url = new URL(source, base);
	} catch {
		throw new RemoteAssetError("the address is not valid.");
	}
	if (url.protocol !== "https:") throw new RemoteAssetError(base ? "it redirects to an address that is not https." : "only https addresses are read.");
	if (url.username || url.password) throw new RemoteAssetError("an address with a user name or password is not read.");
	return url;
}

async function open(url: URL, options: RemoteOptions): Promise<IncomingMessage> {
	const host = url.hostname.replace(/^\[|\]$/g, "");
	let addresses: string[];
	try {
		addresses = isIP(host) ? [host] : await (options.resolve ?? resolveName)(host);
	} catch {
		throw new RemoteAssetError(`${host} was not found.`);
	}
	// Every answer has to be public: a name that also points inside a network is not one to trust.
	if (!addresses.length || !addresses.every(options.allowed ?? isPublicAddress)) throw new RemoteAssetError(`${host} is not on the public internet.`);
	const address = addresses[0]!, family = isIP(address);
	return new Promise((resolve, reject) => {
		const request = (options.request ?? httpsRequest)(
			url,
			{
				agent: false,
				signal: options.signal,
				headers: { accept: "*/*", "accept-encoding": "identity", "user-agent": "opf" },
				// The connection goes to the address checked above, whatever the name answers now.
				lookup: ((_host: string, wanted: { all?: boolean }, done: (error: Error | null, address: unknown, family?: number) => void) => (wanted?.all ? done(null, [{ address, family }]) : done(null, address, family))) as RequestOptions["lookup"],
			},
			resolve,
		);
		request.setTimeout(options.idle ?? REMOTE_LIMITS.idle, () => request.destroy(new RemoteAssetError("the server stopped answering.")));
		request.on("error", (error: NodeJS.ErrnoException) => reject(error instanceof RemoteAssetError || error.name === "AbortError" ? error : new RemoteAssetError(`the connection failed (${error.code ?? error.message}).`)));
		request.end();
	});
}

/** Downloads one file. Throws a RemoteAssetError with the reason when it cannot be used. */
export async function fetchRemote(source: string, options: RemoteOptions): Promise<{ bytes: Uint8Array; mediaType?: string; url: string }> {
	let url = checkedUrl(source);
	for (let hops = 0; ; hops++) {
		const response = await open(url, options), status = response.statusCode ?? 0, location = response.headers.location;
		if (status >= 300 && status < 400 && location) {
			response.destroy();
			if (hops >= REMOTE_LIMITS.redirects) throw new RemoteAssetError("it redirects too many times.");
			url = checkedUrl(location, url);
			continue;
		}
		if (status !== 200) {
			response.destroy();
			throw new RemoteAssetError(`the server answered ${status}.`);
		}
		const tooLarge = () => {
			response.destroy();
			return new RemoteAssetError(`it is larger than ${Math.floor(options.maxBytes / MEGABYTE)} MB.`);
		};
		if (Number(response.headers["content-length"]) > options.maxBytes) throw tooLarge();
		const chunks: Uint8Array[] = [];
		let size = 0;
		try {
			for await (const chunk of response) {
				size += chunk.length;
				if (size > options.maxBytes) throw tooLarge();
				chunks.push(chunk);
			}
		} catch (error) {
			if (error instanceof RemoteAssetError || (error as Error).name === "AbortError") throw error;
			throw new RemoteAssetError("the download stopped before the end.");
		}
		return { bytes: new Uint8Array(Buffer.concat(chunks, size)), mediaType: (response.headers["content-type"] ?? "").replace(/;.*$/s, "").trim().toLowerCase() || undefined, url: url.href };
	}
}
