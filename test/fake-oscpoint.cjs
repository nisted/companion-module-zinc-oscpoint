// A pretend PowerPoint machine running OSCPoint: listens on its own loopback IP (127.0.0.N) and
// sends feedback from that IP to the Companion side, like the real add-in does.
const dgram = require('node:dgram')
const { encode, decode } = require('./stubs/osc.cjs')

class FakeOSCPoint {
	constructor({ ip, port = 35551, feedbackPort = 35550, slides = 10, builds = 3 } = {}) {
		this.ip = ip
		this.port = port
		this.feedbackPort = feedbackPort
		this.slides = slides
		this.builds = builds
		this.state = 'running'
		this.slide = 1
		this.build = 0
		this.name = 'Show.pptx'
		this.received = []
		this.silent = false
	}

	listen() {
		return new Promise((resolve, reject) => {
			this.socket = dgram.createSocket('udp4')
			this.socket.on('message', (b) => this.onMessage(decode(b)))
			this.socket.once('error', reject)
			this.socket.bind(this.port, this.ip, resolve)
		})
	}

	close() {
		return new Promise((r) => {
			try {
				this.socket.close(r)
			} catch {
				r()
			}
		})
	}

	send(address, args) {
		this.socket.send(encode({ address, args }), this.feedbackPort, '127.0.0.1')
	}

	feedback() {
		if (this.silent) return
		this.send('/oscpoint/slideshow/state', [{ type: 's', value: this.state }])
		this.send('/oscpoint/presentation/name', [{ type: 's', value: this.name }])
		this.send('/oscpoint/presentation/slides/count', [{ type: 'i', value: this.slides }])
		this.position()
	}

	position() {
		if (this.silent) return
		this.send('/oscpoint/slideshow/currentslide', [{ type: 'i', value: this.slide }])
		this.send('/oscpoint/slideshow/builds/position', [{ type: 'i', value: this.build }])
		this.send('/oscpoint/slideshow/builds/count', [{ type: 'i', value: this.builds }])
	}

	onMessage(msg) {
		this.received.push(msg)
		const a0 = msg.args[0]?.value
		switch (msg.address) {
			case '/oscpoint/feedbacks/refresh':
				return this.feedback()
			case '/oscpoint/next':
				if (this.build < this.builds) this.build++
				else if (this.slide < this.slides) {
					this.slide++
					this.build = 0
				}
				return this.position()
			case '/oscpoint/previous':
				if (this.build > 0) this.build--
				else if (this.slide > 1) {
					this.slide--
					this.build = this.builds
				}
				return this.position()
			case '/oscpoint/goto/slide':
				this.slide = a0
				this.build = 0
				return this.position()
			case '/oscpoint/slideshow/start':
				this.state = 'running'
				this.slide = a0 ?? 1
				this.build = 0
				this.send('/oscpoint/slideshow/state', [{ type: 's', value: this.state }])
				return this.position()
			case '/oscpoint/slideshow/end':
				this.state = 'edit'
				return this.send('/oscpoint/slideshow/state', [{ type: 's', value: this.state }])
		}
	}

	got(address) {
		return this.received.filter((m) => m.address === address)
	}
}

/** What the module's oscSend does inside Companion: UDP from this computer */
function realOscSend() {
	const sock = dgram.createSocket('udp4')
	sock.unref()
	return (host, port, path, args) => sock.send(encode({ address: path, args }), port, host)
}

module.exports = { FakeOSCPoint, realOscSend }
