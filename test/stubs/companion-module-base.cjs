// Test stand-in for @companion-module/base 2.x: only what the module uses, recording what it is given.
const InstanceStatus = {
	Ok: 'ok', Connecting: 'connecting', Disconnected: 'disconnected', ConnectionFailure: 'connection_failure',
	BadConfig: 'bad_config', UnknownError: 'unknown_error', UnknownWarning: 'unknown_warning',
}
const Regex = { IP: '/^ip$/', PORT: '/^port$/' }
function combineRgb(r, g, b) { return ((r & 0xff) << 16) | ((g & 0xff) << 8) | (b & 0xff) }
class InstanceBase {
	constructor(internal) {
		this._t = internal ?? {}
		this.vars = {}; this.varDefs = {}; this.actions = {}; this.feedbacks = {}; this.presets = null
		this.status = null; this.logs = []; this.checked = []; this.savedConfig = null; this.sentOsc = []
	}
	get label() { return this._t.label ?? 'OSCPoint' }
	saveConfig(c) { this.savedConfig = JSON.parse(JSON.stringify(c)) }
	setActionDefinitions(a) { this.actions = a }
	setFeedbackDefinitions(f) { this.feedbacks = f }
	setPresetDefinitions(structure, presets) {
		if (presets === undefined) throw new Error('setPresetDefinitions needs (structure, presets) in base 2.x')
		this.presets = { structure, presets }
	}
	setVariableDefinitions(d) { if (Array.isArray(d)) throw new Error('Variable definitions should be an object'); this.varDefs = d }
	setVariableValues(v) { for (const [k, x] of Object.entries(v)) { if (x === undefined) delete this.vars[k]; else this.vars[k] = x } }
	getVariableValue(id) { return this.vars[id] }
	checkAllFeedbacks() { this.checked.push('*') }
	checkFeedbacks(...ids) { this.checked.push(...ids) }
	oscSend(host, port, path, args) {
		this.sentOsc.push({ host, port, path, args })
		if (this._t.oscSend) this._t.oscSend(host, port, path, args)
	}
	updateStatus(s, m) { this.status = { s, m: m ?? null } }
	log(level, message) { this.logs.push([level, message]); if (process.env.SHOWLOG) console.log(level, message) }
}
module.exports = { InstanceStatus, Regex, combineRgb, InstanceBase }
