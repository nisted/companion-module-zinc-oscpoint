// Test stand-in for osc.js UDPPort: real UDP (node:dgram), OSC 1.0 messages with i, f, s and b.
const dgram = require('node:dgram')
const { EventEmitter } = require('node:events')
function pad4(n) { return (4 - (n % 4)) % 4 }
function oscString(s) { const b = Buffer.from(s + '\0', 'utf8'); return Buffer.concat([b, Buffer.alloc(pad4(b.length))]) }
function encode(msg) {
	let tags = ','; const parts = []
	for (const a of msg.args ?? []) {
		tags += a.type
		if (a.type === 's') parts.push(oscString(String(a.value)))
		else if (a.type === 'i') { const b = Buffer.alloc(4); b.writeInt32BE(a.value | 0); parts.push(b) }
		else if (a.type === 'f') { const b = Buffer.alloc(4); b.writeFloatBE(Number(a.value)); parts.push(b) }
		else if (a.type === 'b') { const d = Buffer.from(a.value); const len = Buffer.alloc(4); len.writeInt32BE(d.length); parts.push(len, d, Buffer.alloc(pad4(d.length))) }
		else throw new Error('stub osc: type ' + a.type)
	}
	return Buffer.concat([oscString(msg.address), oscString(tags), ...parts])
}
function decode(buf) {
	let p = 0
	const str = () => { const e = buf.indexOf(0, p); const s = buf.toString('utf8', p, e); p = e + 1; p += pad4(p); return s }
	const address = str(); const tags = p < buf.length ? str() : ','
	const args = []
	for (const t of tags.slice(1)) {
		if (t === 's') args.push({ type: 's', value: str() })
		else if (t === 'i') { args.push({ type: 'i', value: buf.readInt32BE(p) }); p += 4 }
		else if (t === 'f') { args.push({ type: 'f', value: buf.readFloatBE(p) }); p += 4 }
		else if (t === 'b') { const len = buf.readInt32BE(p); p += 4; args.push({ type: 'b', value: new Uint8Array(buf.subarray(p, p + len)) }); p += len + pad4(len) }
	}
	return { address, args }
}
class UDPPort extends EventEmitter {
	constructor(o) { super(); this.options = o }
	open() {
		this.socket = dgram.createSocket('udp4')
		this.socket.on('message', (b, rinfo) => { try { this.emit('message', decode(b), undefined, rinfo) } catch (e) { this.emit('error', e) } })
		this.socket.on('error', (e) => this.emit('error', e))
		this.socket.bind(this.options.localPort, this.options.localAddress, () => this.emit('ready'))
	}
	close() { try { this.socket?.close() } catch {} }
}
module.exports = { UDPPort, encode, decode }
