// OSCPoint Rebel: one Companion connection for several PowerPoint machines running OSCPoint.
// Fork of the Zinc OSCPoint module (bitfocus/companion-module-zinc-oscpoint).
// Each PowerPoint machine is an OscpointMachine (machine.js: the original single-machine code);
// this file holds them together: feedback sockets, groups, targets and delays, the main variables,
// in-connection sync, and Companion's definitions. Same design as the QLab Rebel.
const dns = require('node:dns')
const osc = require('osc')
const { InstanceBase, InstanceStatus, combineRgb } = require('@companion-module/base')
const UpgradeScripts = require('./upgrades')
const { OscpointMachine } = require('./machine')
const {
	GetConfigFields,
	applyActionSettings,
	applyConnectionPage,
	delayChoices,
	fixedName,
	friendlyName,
	groupCount,
	groupName,
	machineCount,
	machineLabel,
	machineSettings,
	range,
	settableFields,
	validateConfig,
} = require('./rebel/config')
const { firingPlan, followSlot, groupTops, resolveTarget, targetChoices } = require('./rebel/targets')
const { buildPresets } = require('./rebel/presets')
const { optionDefaults } = require('./rebel/options')
const { addTooltips } = require('./rebel/tooltips')

/** Batch Companion updates (variables, feedback checks) this long, in ms */
const BatchMs = 15
/** Rebuild the action/feedback lists this long after the last change, in ms */
const RedefineMs = 500

/** Style properties each advanced feedback sets (base 2.1 asks for them) */
const AdvancedAffects = {
	mediaProgressBar: ['imageBuffer', 'bgcolor'],
}

const normaliseIp = (ip) => String(ip ?? '').replace(/^::ffff:/i, '')

class OscpointRebel extends InstanceBase {
	constructor(internal) {
		super(internal)
		/** @type {Map<number, OscpointMachine>} */
		this.machines = new Map()
		/** UDP sockets by local port */
		this.sockets = new Map()
		this.followed = 0
		this.pendingVars = {}
		this.pendingChecks = new Set()
		this.config = {}
		this.warnedRouting = new Set()
	}

	// ---- Companion lifecycle ----

	async init(config) {
		this.config = validateConfig({ ...config })
		// save back anything filled in (an upgraded config arrives with gaps, and Companion greys out Save until they're filled)
		if (configChanged(config, this.config)) this.saveConfig(this.config)
		this.log('info', 'OSCPoint Rebel started')
		this.startMachines()
		this.updateSockets()
		this.defineAll()
		this.updateOverallStatus()
	}

	async configUpdated(config) {
		const next = validateConfig({ ...config })
		const fromPage = applyConnectionPage(this.config, next)
		if (fromPage || configChanged(config, next)) this.saveConfig(next)
		this.useConfig(next)
	}

	async destroy() {
		for (const m of this.machines.values()) m.stop()
		this.machines.clear()
		for (const s of this.sockets.values()) {
			try {
				s.port.close()
			} catch {
				/* already closed */
			}
		}
		this.sockets.clear()
		clearTimeout(this.varTimer)
		clearTimeout(this.checkTimer)
		clearTimeout(this.redefineTimer)
	}

	getConfigFields() {
		return GetConfigFields(this.config)
	}

	/** Start using a config: restart only the machines whose settings changed */
	useConfig(next) {
		const old = this.config
		this.config = next
		const count = machineCount(next)
		for (const [slot, m] of this.machines) {
			if (slot > count) {
				m.stop()
				this.machines.delete(slot)
				this.clearMachineVars(m)
			}
		}
		for (let slot = 1; slot <= count; slot++) {
			const before = JSON.stringify(machineSettings(old, slot))
			const after = JSON.stringify(machineSettings(next, slot))
			if (!this.machines.has(slot)) this.startMachine(slot)
			else if (before !== after) {
				this.log('info', `${machineLabel(next, slot)}: settings changed, reconnecting`)
				this.machines.get(slot).stop()
				this.startMachine(slot)
			}
		}
		this.updateSockets()
		this.refollow(true)
		this.defineAll()
		this.updateOverallStatus()
	}

	startMachines() {
		for (let slot = 1; slot <= machineCount(this.config); slot++) this.startMachine(slot)
		this.refollow(true)
	}

	startMachine(slot) {
		const m = new OscpointMachine(this.machineHost(), slot)
		this.machines.set(slot, m)
		m.compiled = { actions: m.compileActions(), feedbacks: m.compileFeedbacks() }
		const settings = machineSettings(this.config, slot)
		m.start(settings)
		this.resolveHost(m)
		return m
	}

	/** Look up a host name once, so feedback from that machine's IP can be matched to it */
	resolveHost(m) {
		const host = m.config.remotehost
		m.resolvedIp = undefined
		if (!host || /^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return
		dns.lookup(host, { family: 4 }, (err, address) => {
			if (this.machines.get(m.slot) !== m) return
			if (err) this.log('warn', `${machineLabel(this.config, m.slot)}: couldn't look up "${host}": ${err.message}`)
			else m.resolvedIp = address
		})
	}

	machineSlots() {
		return range(machineCount(this.config))
	}

	isConnected(slot) {
		return !!this.machines.get(slot)?.isConnected
	}

	// ---- feedback sockets ----

	/** Open one UDP socket per feedback port in use (shared port, plus any machine's own port) */
	updateSockets() {
		const wanted = new Set()
		for (const m of this.machines.values()) if (m.running) wanted.add(Number(m.config.localport))
		for (const [port, s] of this.sockets) {
			if (wanted.has(port)) continue
			try {
				s.port.close()
			} catch {
				/* already closed */
			}
			this.sockets.delete(port)
		}
		for (const port of wanted) {
			if (this.sockets.has(port)) continue
			const udp = new osc.UDPPort({ localAddress: '0.0.0.0', localPort: port, metadata: true })
			const entry = { port: udp, ok: false }
			this.sockets.set(port, entry)
			udp.on('ready', () => {
				entry.ok = true
				this.log('info', `Listening for OSCPoint feedback on port ${port}`)
			})
			udp.on('message', (msg, _timeTag, info) => this.route(port, info, msg))
			udp.on('error', (err) => {
				const why = err?.code === 'EADDRINUSE' ? `Feedback port ${port} is in use elsewhere` : `Feedback port ${port}: ${err?.message ?? err}`
				this.log('error', why)
				for (const m of this.machines.values()) {
					if (m.running && Number(m.config.localport) === port) m.updateStatus(InstanceStatus.ConnectionFailure, why)
				}
			})
			udp.open()
		}
	}

	/** Hand a message to the machine it came from: same feedback port, matched by IP */
	route(port, info, msg) {
		const from = normaliseIp(info?.address)
		const onPort = [...this.machines.values()].filter((m) => m.running && Number(m.config.localport) === port)
		if (onPort.length === 0) return
		const matches = onPort.filter((m) => normaliseIp(m.ip) === from)
		let target = matches[0]
		if (matches.length > 1) this.warnRouting(`ip:${from}:${port}`, `Two machines on feedback port ${port} have the IP ${from}; giving its feedback to ${machineLabel(this.config, target.slot)}. Check the IPs on the connection page.`)
		if (!target && onPort.length === 1) target = onPort[0] // one machine on this port: no need to match the IP
		if (!target) {
			this.warnRouting(`unknown:${from}:${port}`, `Feedback on port ${port} from ${from}, which isn't a machine on this connection; ignored.`)
			return
		}
		target.receive(msg)
	}

	warnRouting(key, msg) {
		if (this.warnedRouting.has(key)) return
		this.warnedRouting.add(key)
		this.log('warn', msg)
	}

	// ---- what the machines call (see machine.js) ----

	machineHost() {
		return {
			machineVars: (m, values) => this.machineVars(m, values),
			machineFeedbacks: (m, ids) => {
				if (ids.includes('helperOnline')) this.droidChanged()
				this.queueChecks(ids)
			},
			machineStatus: (m) => this.machineStatusChanged(m),
			machineLog: (m, level, message) => this.log(level, `${machineLabel(this.config, m.slot)}: ${message}`),
			machineListsChanged: (m) => {
				if (m.compiled) m.compiled.actions = m.compileActions()
				this.redefineSoon()
			},
			oscSend: (host, port, path, args) => {
				const n = Number(port)
				if (!host || !Number.isInteger(n) || n < 1 || n > 65535) {
					this.warnRouting(`send:${host}:${port}`, `Not sending ${path}: "${host}:${port}" isn't a usable address`)
					return
				}
				this.oscSend(host, n, path, args)
			},
		}
	}

	machineVars(m, values) {
		if (this.machines.get(m.slot) !== m) return
		const prefix = fixedName(m.slot).toLowerCase() + '_'
		for (const [k, v] of Object.entries(values)) {
			this.pendingVars[prefix + k] = v
			if (m.slot === this.followed) this.pendingVars[k] = v
		}
		this.flushVarsSoon()
		this.queueChecks(['syncOutOfStep'])
	}

	machineStatusChanged(m) {
		if (this.machines.get(m.slot) !== m) return
		this.refollow(false)
		this.publishMachineStatus()
		this.updateOverallStatus()
		// feedbacks follow the top connected machine: a change of top means any feedback may differ
		this.queueChecks([])
	}

	clearMachineVars(m) {
		const prefix = fixedName(m.slot).toLowerCase() + '_'
		for (const k of m.vars.keys()) this.pendingVars[prefix + k] = undefined
		this.flushVarsSoon()
	}

	/** The main (unprefixed) variables follow the top connected machine of the default group */
	refollow(force) {
		const slot = followSlot(this.config, (s) => this.isConnected(s), 'default')
		if (slot === this.followed && !force) return
		const oldVars = this.machines.get(this.followed)?.vars ?? new Map()
		const newVars = this.machines.get(slot)?.vars ?? new Map()
		for (const k of oldVars.keys()) if (!newVars.has(k)) this.pendingVars[k] = undefined
		for (const [k, v] of newVars) this.pendingVars[k] = v
		const changed = slot !== this.followed
		this.followed = slot
		this.pendingVars.follow = slot ? fixedName(slot) : ''
		this.pendingVars.follow_name = slot ? friendlyName(this.config, slot) : ''
		this.flushVarsSoon()
		if (changed) this.redefineSoon()
	}

	/** Is this machine's OSCPoint Droid responding? */
	hasDroid(slot) {
		const m = this.machines.get(slot)
		return !!(m && m.running && m.helperOnline)
	}

	/** Machines of a Target that are set up but have no OSCPoint Droid responding */
	droidMissing(targetValue) {
		const t = this.single() ? { slots: [1] } : resolveTarget(this.config, targetValue ?? 'default')
		if (!t) return []
		return t.slots.filter((slot) => this.machines.get(slot)?.running && !this.hasDroid(slot))
	}

	droidNames(slots) {
		return slots.map((slot) => friendlyName(this.config, slot)).join(', ')
	}

	/** A Droid came or went: its variables and the red "No Droid" looks */
	droidChanged() {
		this.publishDroid()
		this.queueChecks(['droidMissing'])
	}

	publishDroid() {
		this.pendingVars.droid_missing = this.droidNames(this.droidMissing('default'))
		this.pendingVars.all_droid_missing = this.droidNames(this.droidMissing('all'))
		for (let g = 1; g <= groupCount(this.config); g++) this.pendingVars[`g${g}_droid_missing`] = this.droidNames(this.droidMissing(`g${g}`))
		for (const slot of this.machineSlots()) {
			const m = this.machines.get(slot)
			const p = fixedName(slot).toLowerCase()
			const port = Number(m?.config?.helperPort ?? 0)
			this.pendingVars[`${p}_droid`] = !m || !m.running ? 'not set up' : !(port > 0) ? 'not used' : this.hasDroid(slot) ? 'yes' : 'no'
		}
		this.flushVarsSoon()
	}

	publishMachineStatus() {
		this.publishDroid()
		const tops = groupTops(this.config, (s) => this.isConnected(s))
		const topOf = new Map()
		for (const [g, slot] of Object.entries(tops)) {
			if (!slot) {
				this.pendingVars[`${g}_top`] = ''
				this.pendingVars[`${g}_top_name`] = ''
				continue
			}
			const name = g === 'all' ? 'All' : groupName(this.config, Number(g.slice(1)))
			if (!topOf.has(slot)) topOf.set(slot, [])
			topOf.get(slot).push(name)
			this.pendingVars[`${g}_top`] = fixedName(slot)
			this.pendingVars[`${g}_top_name`] = friendlyName(this.config, slot)
		}
		for (const slot of this.machineSlots()) {
			const m = this.machines.get(slot)
			const p = fixedName(slot).toLowerCase()
			let status
			if (!m || !m.running) status = 'Not set up'
			else if (!m.isConnected) status = 'Offline'
			else if (topOf.has(slot)) status = `Top of ${topOf.get(slot).join(', ')}`
			else status = 'Connected'
			this.pendingVars[`${p}_status`] = status
			this.pendingVars[`${p}_name`] = friendlyName(this.config, slot)
			this.pendingVars[`${p}_host`] = m?.config.remotehost ?? ''
		}
		this.flushVarsSoon()
	}

	updateOverallStatus() {
		const set = this.machineSlots().filter((s) => this.machines.get(s)?.running)
		if (set.length === 0) {
			this.updateStatus(InstanceStatus.BadConfig, 'No PowerPoint machine set up yet (give a machine a Remote IP)')
			return
		}
		const down = set.filter((s) => !this.isConnected(s))
		const why = () =>
			down.map((s) => `${machineLabel(this.config, s)}: ${this.machines.get(s)?.statusMessage || 'offline'}`).join('\n')
		if (down.length === 0) {
			this.updateStatus(InstanceStatus.Ok, set.length === 1 ? 'Connected' : `All ${set.length} machines connected`)
		} else if (down.length === set.length) {
			const failed = set.some((s) => this.machines.get(s)?.status === InstanceStatus.ConnectionFailure)
			this.updateStatus(failed ? InstanceStatus.ConnectionFailure : InstanceStatus.Connecting, why())
		} else {
			this.updateStatus(InstanceStatus.UnknownWarning, why())
		}
	}

	flushVarsSoon() {
		if (this.varTimer !== undefined) return
		this.varTimer = setTimeout(() => {
			this.varTimer = undefined
			const values = this.pendingVars
			this.pendingVars = {}
			if (Object.keys(values).length > 0) this.setVariableValues(values)
		}, BatchMs)
	}

	/** Feedback checks, batched. An empty list means every feedback. */
	queueChecks(ids) {
		if (ids.length === 0) this.pendingChecks.add('*')
		for (const id of ids) this.pendingChecks.add(id)
		if (this.checkTimer !== undefined) return
		this.checkTimer = setTimeout(() => {
			this.checkTimer = undefined
			const list = [...this.pendingChecks]
			this.pendingChecks.clear()
			if (list.includes('*')) this.checkAllFeedbacks()
			else {
				const known = list.filter((id) => this.feedbackIds?.has(id))
				if (known.length > 0) this.checkFeedbacks(...known)
			}
		}, BatchMs)
	}

	redefineSoon() {
		clearTimeout(this.redefineTimer)
		this.redefineTimer = setTimeout(() => this.defineAll(), RedefineMs)
	}

	// ---- definitions ----

	/** The machine whose lists fill the dropdowns (custom shows): the one the main variables follow, else machine 1 */
	listMachine() {
		return this.machines.get(this.followed) ?? this.machines.get(1)
	}

	defineAll() {
		clearTimeout(this.redefineTimer)
		if (!this.listMachine()) return
		const actions = this.actionDefinitions()
		const feedbacks = this.feedbackDefinitions()
		this.setActionDefinitions(actions)
		this.setFeedbackDefinitions(feedbacks)
		this.feedbackIds = new Set(Object.keys(feedbacks))
		this.defineVariables()
		const { structure, presets } = buildPresets(this, actions, feedbacks)
		this.setPresetDefinitions(structure, presets)
		this.publishMachineStatus()
		this.queueChecks([])
	}

	/** One PowerPoint machine: no groups, targets or delays */
	single() {
		return machineCount(this.config) === 1
	}

	targetOption(tooltip) {
		return {
			type: 'dropdown',
			label: 'Target',
			id: 'target',
			default: 'default',
			choices: targetChoices(this.config),
			tooltip:
				tooltip ??
				'Which PowerPoint machine(s) this goes to. Default group (default): the group picked on the connection page. A group: its ' +
					'top connected machine fires straight away, the others after their delay; if the top one is offline the next connected ' +
					"one steps up. A machine: that machine only. As an expression it can also be a group name, a machine's own name, its " +
					'fixed name (ZOSCP2) or a slot number.',
		}
	}

	delayOption() {
		return {
			type: 'dropdown',
			label: 'Delay time (ms)',
			id: 'delay',
			default: 'own',
			allowCustom: true,
			choices: delayChoices(true),
			tooltip:
				"How long the machines below the top one wait, in milliseconds. Each machine's own delay (default) uses the connection " +
				'page. Pick one or type any number, 0 or more, no upper limit; text and negative numbers are logged and each machine\'s ' +
				'own delay is used. The top connected machine always fires straight away.',
		}
	}

	actionDefinitions() {
		const base = this.listMachine().compiled.actions
		const out = {}
		for (const [id, def] of Object.entries(base)) {
			out[id] = {
				name: def.name,
				description: def.description,
				options: this.single()
					? addTooltips('action', id, def.options)
					: [...addTooltips('action', id, def.options), this.targetOption(), this.delayOption()],
				callback: async (action, context) => this.runAction(id, action, context),
			}
		}
		const rebel = this.rebelActions()
		if (this.single()) {
			delete rebel.syncMachines
			delete rebel.openFromMachine
		}
		return { ...out, ...rebel }
	}

	/** Run one of the original actions on every machine the Target gives, at its delay */
	async runAction(id, action, context, targetValue) {
		const plan = firingPlan(
			this.config,
			(s) => this.isConnected(s),
			targetValue ?? (this.single() ? 'm1' : action.options.target ?? 'legacy'),
			action.options.delay ?? 'own',
			(level, msg) => this.log(level, `${id}: ${msg}`),
		)
		const needsDroid = DroidActions.has(id)
		const run = async (slot) => {
			const m = this.machines.get(slot)
			const def = m?.compiled?.actions[id]
			if (!def) return
			if (needsDroid && !this.hasDroid(slot)) {
				this.log('info', `${machineLabel(this.config, slot)}: ${def.name} skipped, its OSCPoint Droid isn't responding`)
				return
			}
			try {
				await def.callback({ ...action, actionId: id }, context)
			} catch (e) {
				this.log('error', `${machineLabel(this.config, slot)}: ${def.name} failed: ${e?.message ?? e}`)
			}
		}
		const now = []
		for (const { slot, ms } of plan) {
			if (ms === 0) now.push(run(slot))
			else setTimeout(() => void run(slot), ms)
		}
		await Promise.all(now)
	}

	feedbackDefinitions() {
		const base = this.listMachine().compiled.feedbacks
		const out = {}
		for (const [id, def] of Object.entries(base)) {
			const feedback = {
				type: def.type,
				name: def.name,
				description: def.description,
				options: this.single()
					? addTooltips('feedback', id, def.options)
					: [
							...addTooltips('feedback', id, def.options),
							this.targetOption('Which machine this shows: the top connected machine of a group, or one machine. Default: the default group.'),
						],
				callback: async (fb, context) => {
					const slot = this.single() ? 1 : followSlot(this.config, (s) => this.isConnected(s), fb.options.target ?? 'legacy')
					const own = this.machines.get(slot)?.compiled?.feedbacks[id]
					if (!own) return def.type === 'boolean' ? false : {}
					return own.callback(fb, context)
				},
			}
			if (def.type === 'boolean') feedback.defaultStyle = def.defaultStyle
			if (def.type === 'advanced') feedback.affectedProperties = AdvancedAffects[id] ?? ['imageBuffer']
			if (def.showInvert !== undefined) feedback.showInvert = def.showInvert
			out[id] = feedback
		}
		const rebel = this.rebelFeedbacks()
		if (this.single()) delete rebel.syncOutOfStep
		return { ...out, ...rebel }
	}

	defineVariables() {
		const defs = {}
		const machineDefs = this.listMachine().compileVariables()
		for (const [id, d] of Object.entries(machineDefs)) defs[id] = { name: d.name }
		defs.follow = { name: 'Fixed name of the machine the main variables follow (top connected machine of the default group)' }
		defs.follow_name = { name: 'Name of the machine the main variables follow' }
		defs.all_top = { name: 'Group All: fixed name of its top connected machine' }
		defs.all_top_name = { name: 'Group All: name of its top connected machine' }
		defs.droid_missing = { name: 'Machines of the default group with no OSCPoint Droid responding (names, blank when all have one)' }
		defs.all_droid_missing = { name: 'Machines with no OSCPoint Droid responding (names, blank when all have one)' }
		for (let g = 1; g <= groupCount(this.config); g++) {
			defs[`g${g}_top`] = { name: `Group ${groupName(this.config, g)}: fixed name of its top connected machine` }
			defs[`g${g}_top_name`] = { name: `Group ${groupName(this.config, g)}: name of its top connected machine` }
			defs[`g${g}_droid_missing`] = { name: `Group ${groupName(this.config, g)}: machines with no OSCPoint Droid responding` }
		}
		for (const slot of this.machineSlots()) {
			const p = fixedName(slot).toLowerCase()
			const label = machineLabel(this.config, slot)
			defs[`${p}_status`] = { name: `${label}: status (Not set up / Offline / Connected / Top of ...)` }
			defs[`${p}_name`] = { name: `${label}: name` }
			defs[`${p}_host`] = { name: `${label}: Remote IP` }
			defs[`${p}_droid`] = { name: `${label}: OSCPoint Droid responding (yes / no / not used / not set up)` }
			for (const [id, d] of Object.entries(machineDefs)) defs[`${p}_${id}`] = { name: `${label}: ${d.name}` }
		}
		this.setVariableDefinitions(defs)
	}

	// ---- the Rebel's own actions and feedbacks ----

	machineChoices() {
		return this.machineSlots().map((slot) => ({ id: `m${slot}`, label: machineLabel(this.config, slot) }))
	}

	sourceOption() {
		return {
			type: 'dropdown',
			label: 'Sync to',
			id: 'source',
			default: 'top',
			choices: [{ id: 'top', label: "Top connected machine of the Target's group" }, ...this.machineChoices()],
			tooltip:
				"The machine the others are brought into step with. Top connected machine of the Target's group (default): e.g. Main, or " +
				'whichever machine has stepped up. Or any machine on this connection. As an expression: a fixed name (ZOSCP1), a name or a slot number.',
		}
	}

	/** The source machine of a sync: a picked machine, or the top connected one of the Target */
	sourceSlot(options) {
		const src = String(options.source ?? 'top').trim()
		if (src === '' || src === 'top') return followSlot(this.config, (s) => this.isConnected(s), options.target ?? 'default')
		const t = resolveTarget(this.config, src)
		return t && t.slots.length === 1 ? t.slots[0] : 0
	}

	/** Machines of the Target, minus the source */
	syncTargets(options, source) {
		const t = resolveTarget(this.config, options.target ?? 'default')
		if (!t) {
			this.log('warn', `Sync: Target "${options.target}" isn't a group or machine on this connection`)
			return []
		}
		return t.slots.filter((s) => s !== source && this.isConnected(s))
	}

	rebelActions() {
		const which = [{ id: 'connection', label: 'The whole connection' }, ...this.machineChoices()]
		const fields = settableFields(this.config)
		return {
			syncMachines: {
				name: 'Sync: bring machines into step',
				description:
					"Moves every connected machine of the Target to the same slide and build as the machine picked in 'Sync to'. Put it on " +
					'a button for "sync now", or in a trigger to keep them following.',
				options: [
					this.targetOption(
						'The machines to bring into step (the Sync to machine itself is left alone). Default: the default group. As an ' +
							"expression: a group name, a machine's name, a fixed name (ZOSCP2) or a slot number.",
					),
					this.sourceOption(),
					{
						type: 'checkbox',
						label: 'Also mirror start / end / pause of the slide show',
						id: 'mirrorStartStop',
						default: true,
						tooltip:
							'On (default): if the Sync to machine has ended its show, the others end theirs; if theirs isn\'t running, it starts at ' +
							'the right slide; pause and resume are copied. Off: only slide and build, and only on machines already in a show.',
					},
					{
						type: 'checkbox',
						label: 'Use OSCPoint Droid to jump straight to the build (no flash-through)',
						id: 'useHelper',
						default: false,
						tooltip:
							"Off (default): steps through the builds with Next/Previous. On: where a machine's OSCPoint Droid is responding, " +
							'jumps straight to the slide and build.',
					},
					{
						type: 'number',
						label: 'Delay between build steps (ms)',
						id: 'stepDelay',
						default: 30,
						min: 0,
						max: 1000,
						tooltip: 'Gap between each Next or Previous when stepping through builds, 0 to 1000 ms. Default: 30.',
					},
					{
						type: 'number',
						label: 'Wait after starting slide show (ms)',
						id: 'startDelay',
						default: 1000,
						min: 0,
						max: 10000,
						tooltip: 'How long to wait after starting a show before stepping to the build, 0 to 10000 ms. Default: 1000.',
					},
				],
				callback: async (action) => {
					const source = this.sourceSlot(action.options)
					const src = this.machines.get(source)
					if (!src || !src.isConnected) {
						this.log('info', `Sync: the Sync to machine "${action.options.source}" isn't connected; nothing done`)
						return
					}
					const opts = {
						sourceSlide: src.getVariableValue('currentSlide'),
						sourceBuild: src.getVariableValue('buildPosition'),
						sourceState: src.getVariableValue('state'),
						mirrorStartStop: action.options.mirrorStartStop !== false,
						useHelper: action.options.useHelper === true,
						stepDelay: action.options.stepDelay ?? 30,
						startDelay: action.options.startDelay ?? 1000,
					}
					await Promise.all(this.syncTargets(action.options, source).map((slot) => this.machines.get(slot).syncTo(opts)))
				},
			},
			openFromMachine: {
				name: "Sync: open the Sync to machine's presentation",
				description:
					"Opens the presentation the Sync to machine has open, from each Target machine's own active folder (or switches to it if " +
					'already open). File access must be enabled in OSCPoint on those machines.',
				options: [
					this.targetOption('The machines that should open the file (the Sync to machine itself is left alone). Default: the default group.'),
					this.sourceOption(),
				],
				callback: async (action) => {
					const source = this.sourceSlot(action.options)
					const name = this.machines.get(source)?.getVariableValue('presentationName')
					for (const slot of this.syncTargets(action.options, source)) this.machines.get(slot).openMatching(name)
				},
			},
			connectionSetSettings: {
				name: 'Set connection settings',
				description:
					"Changes this connection's settings. Pick the machine (or the whole connection) and fill in only what you want to change; " +
					'blank = leave as is. Anything set here shows on the connection page as set by an action, with a Change back switch. ' +
					'Put it in a trigger on "variable changed" to drive the connection from a variable.',
				options: [
					{
						type: 'dropdown',
						label: 'Settings of',
						id: 'which',
						default: 'connection',
						disableAutoExpression: true,
						choices: which,
						tooltip: 'Which settings to show below: the whole connection (default), or one machine. Only the fields shown are changed.',
					},
					...fields.map((f) => ({
						type: 'textinput',
						id: f.id,
						label: f.label,
						default: '',
						useVariables: true,
						isVisibleExpression: f.slot === undefined ? "$(options:which) == 'connection'" : `$(options:which) == 'm${f.slot}'`,
						tooltip: `${f.hint} Blank (default) = leave as is. Values that don't fit are skipped and logged.`,
					})),
				],
				callback: async (action) => {
					const which = action.options.which ?? 'connection'
					const values = {}
					for (const f of settableFields(this.config)) {
						const shown = f.slot === undefined ? which === 'connection' : which === `m${f.slot}`
						if (shown) values[f.id] = action.options[f.id] ?? ''
					}
					const next = applyActionSettings(this.config, values, (msg) => this.log('warn', msg))
					if (next === null) return
					validateConfig(next)
					this.saveConfig(next)
					this.useConfig(next)
				},
			},
		}
	}

	rebelFeedbacks() {
		return {
			droidMissing: {
				type: 'boolean',
				name: 'Droid: not responding',
				description:
					'On while a machine of the Target is set up but its OSCPoint Droid is not responding. The Droid presets use it to go red ' +
					'and list the machines (variable droid_missing).',
				options: this.single()
					? []
					: [
							this.targetOption(
								'The machines to check: on if any of them has no OSCPoint Droid responding. Default: the default group.',
							),
						],
				defaultStyle: { bgcolor: combineRgb(200, 0, 0), color: combineRgb(255, 255, 255) },
				callback: (fb) => this.droidMissing(this.single() ? 'm1' : (fb.options.target ?? 'default')).length > 0,
			},
			machineStatus: {
				type: 'boolean',
				name: 'Machine status',
				description: 'On when a PowerPoint machine is connected, offline, or the top connected machine of a group.',
				options: [
					{
						type: 'dropdown',
						label: 'Machine',
						id: 'machine',
						default: 'm1',
						choices: this.machineChoices(),
						tooltip: 'Which machine. Default: ZOSCP1.',
					},
					{
						type: 'dropdown',
						label: 'Is',
						id: 'state',
						default: 'connected',
						disableAutoExpression: true,
						choices: [
							{ id: 'connected', label: 'Connected' },
							{ id: 'offline', label: 'Offline (or not set up)' },
							{ id: 'top', label: 'Top of a group' },
						],
						tooltip:
							'Connected (default): OSCPoint is replying. Offline: set up but not replying, or not set up. Top of a group: the top ' +
							'connected machine of the group below.',
					},
					{
						type: 'dropdown',
						label: 'Group',
						id: 'group',
						default: 'default',
						isVisibleExpression: "$(options:state) == 'top'",
						choices: [
							{ id: 'default', label: 'Default group' },
							{ id: 'all', label: 'All' },
							...range(groupCount(this.config)).map((g) => ({ id: `g${g}`, label: groupName(this.config, g) })),
						],
						tooltip: 'For "Top of a group": which group. Default: the default group.',
					},
				],
				defaultStyle: { bgcolor: combineRgb(0, 102, 0), color: combineRgb(255, 255, 255) },
				callback: (fb) => {
					const slot = Number(String(fb.options.machine ?? '').replace(/^(m|ZOSCP)/i, ''))
					switch (fb.options.state) {
						case 'offline':
							return !this.isConnected(slot)
						case 'top':
							return this.isConnected(slot) && followSlot(this.config, (s) => this.isConnected(s), fb.options.group ?? 'default') === slot
						default:
							return this.isConnected(slot)
					}
				},
			},
			syncOutOfStep: {
				type: 'boolean',
				name: 'Sync: machine out of step',
				description: "On when a machine isn't on the same slide and build as the Sync to machine.",
				options: [
					{
						type: 'dropdown',
						label: 'Machine',
						id: 'machine',
						default: 'm2',
						choices: this.machineChoices(),
						tooltip: 'The machine to check. Default: ZOSCP2.',
					},
					{ ...this.sourceOption(), default: 'm1', tooltip: 'The machine to compare with. Default: ZOSCP1. "Top connected machine" uses the default group.' },
				],
				defaultStyle: { bgcolor: combineRgb(200, 0, 0), color: combineRgb(255, 255, 255) },
				callback: (fb) => {
					const slot = Number(String(fb.options.machine ?? '').replace(/^(m|ZOSCP)/i, ''))
					const source = this.sourceSlot({ source: fb.options.source, target: 'default' })
					const a = this.machines.get(slot)
					const b = this.machines.get(source)
					if (!a?.isConnected || !b?.isConnected || slot === source) return false
					return (
						String(a.getVariableValue('currentSlide')) !== String(b.getVariableValue('currentSlide')) ||
						String(a.getVariableValue('buildPosition')) !== String(b.getVariableValue('buildPosition'))
					)
				},
			},
		}
	}
}

/** Actions that only work through OSCPoint Droid */
const DroidActions = new Set(['helperCustomShowStart', 'helperCustomShowRefresh', 'helperGotoBuild', 'helperNotesScroll', 'helperNotesFont', 'helperOverlay'])

/** Did filling in the config change anything that was stored? */
function configChanged(stored, filled) {
	for (const [k, v] of Object.entries(filled ?? {})) {
		if (JSON.stringify(stored?.[k]) !== JSON.stringify(v)) return true
	}
	return false
}

/** Every option's default for every action and feedback (for upgrades and presets) */
function allOptionDefaults() {
	const quiet = new Proxy({}, { get: () => () => undefined })
	const m = new OscpointMachine(quiet, 1)
	const actions = {}
	for (const [id, def] of Object.entries(m.compileActions())) actions[id] = optionDefaults(addTooltips('action', id, def.options))
	const feedbacks = {}
	for (const [id, def] of Object.entries(m.compileFeedbacks())) feedbacks[id] = optionDefaults(addTooltips('feedback', id, def.options))
	return { actions, feedbacks }
}

module.exports = OscpointRebel
module.exports.UpgradeScripts = UpgradeScripts
module.exports.allOptionDefaults = allOptionDefaults
module.exports.configChanged = configChanged
