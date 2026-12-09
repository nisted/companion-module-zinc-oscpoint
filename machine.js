// OSCPoint Rebel: one PowerPoint machine.
// The original single-connection code (actions.js, feedbacks.js, variables.js, osc-listener.js)
// is written against a Companion "self". Each machine gives it one of its own: the same calls,
// but variables, status, logs and OSC go to the Rebel connection, tagged with the machine slot.
const { InstanceStatus } = require('@companion-module/base')
const createListener = require('./osc-listener')
const UpdateActions = require('./actions')
const UpdateFeedbacks = require('./feedbacks')
const UpdateVariableDefinitions = require('./variables')
const variableDefaults = require('./variable-defaults')

class OscpointMachine {
	/**
	 * @param {object} host - the Rebel connection (see main.js machineHost())
	 * @param {number} slot
	 */
	constructor(host, slot) {
		this.host = host
		this.slot = slot
		this.config = { remotehost: '', remoteport: 35551, localport: 35550, heartbeatTimeout: 10, helperPort: 35553 }
		this.vars = new Map()
		this.listener = createListener()
		this.status = InstanceStatus.Disconnected
		this.statusMessage = ''
		this.running = false
		// state the original code keeps on its "self"
		this.files = []
		this.fileIndex = 0
		this.fileCount = 0
		this.presentations = []
		this.presentation = { sections: [] }
		this.presentationsIndex = 0
		this.presentationsCount = 0
		this.sectionIndex = 0
		this.customShows = []
		this.helperOnline = false
		this.syncExpected = null
	}

	/** Connected = OSCPoint has replied (or the timeout is off and the machine has an IP) */
	get isConnected() {
		return this.running && this.status === InstanceStatus.Ok
	}

	get ip() {
		return this.resolvedIp ?? this.config.remotehost
	}

	start(settings) {
		this.config = { ...settings }
		this.running = this.config.remotehost !== ''
		this.setVariableValues(variableDefaults)
		if (!this.running) {
			this.updateStatus(InstanceStatus.BadConfig, 'Not set up (no Remote IP)')
			return
		}
		this.listener.start(this)
	}

	stop() {
		this.running = false
		this.listener.stop()
	}

	/** An OSC message that came from this machine's IP */
	receive(oscMsg) {
		if (this.running) this.listener.receive(oscMsg, this)
	}

	// ---- the Companion "self" the original code uses ----

	log(level, message) {
		this.host.machineLog(this, level, message)
	}

	updateStatus(status, message) {
		const changed = status !== this.status || (message ?? '') !== this.statusMessage
		this.status = status
		this.statusMessage = message ?? ''
		if (changed) this.host.machineStatus(this)
	}

	setVariableValues(values) {
		const changed = {}
		for (const [k, v] of Object.entries(values)) {
			if (this.vars.get(k) === v) continue
			if (v === undefined) this.vars.delete(k)
			else this.vars.set(k, v)
			changed[k] = v
		}
		if (Object.keys(changed).length) this.host.machineVars(this, changed)
	}

	getVariableValue(id) {
		return this.vars.get(id)
	}

	checkFeedbacks(...ids) {
		this.host.machineFeedbacks(this, ids)
	}

	oscSend(hostName, port, path, args) {
		this.host.oscSend(hostName, port, path, args)
	}

	/** The custom show list changed: the connection rebuilds its action list */
	updateActions() {
		this.host.machineListsChanged(this)
	}

	setActionDefinitions(defs) {
		this._actions = defs
	}

	setFeedbackDefinitions(defs) {
		this._feedbacks = defs
	}

	setVariableDefinitions(defs) {
		this._variables = defs
	}

	// ---- definitions, compiled for this machine (callbacks act on this machine) ----

	compileActions() {
		UpdateActions(this)
		return this._actions ?? {}
	}

	compileFeedbacks() {
		UpdateFeedbacks(this)
		return this._feedbacks ?? {}
	}

	compileVariables() {
		UpdateVariableDefinitions(this)
		return this._variables ?? {}
	}
}

module.exports = { OscpointMachine }
