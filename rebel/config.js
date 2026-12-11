// OSCPoint Rebel: the connection page.
// Several PowerPoint machines (slots ZOSCP1, ZOSCP2...), groups of machines, settings shared by
// every machine (with an "own settings" switch per machine), and the settings that the
// 'Set connection settings' action can change (each with a Change back switch).
// Pattern taken from the QLab Rebel (nisted/companion-module-figure53-qlab-advance).

const DefaultMachineCount = 3
const DefaultGroupCount = 1
const MaxCount = 9999

const Defaults = {
	listen_port: 35550,
	remote_port: 35551,
	helper_port: 35553,
	heartbeat: 10,
}

const DefaultNames = ['Main', 'Backup', 'Backup 2']

const CrewNotice =
	"This tweaked OSCPoint module is part of a little crew of Companion modules: some brand new, some old favourites given a good tweak. " +
	"Want to know who else is in the crew, or grab the freshest version of each one? It's all here: " +
	'<a href="https://github.com/nisted/companion-modules" target="_blank">github.com/nisted/companion-modules</a>'

/** Machine slots that get a "found on the network" list (each needs its own entry in manifest.json) */
const DiscoverySlots = 8

/** Where the help lives online, for the More info links */
const HelpUrl = 'https://github.com/nisted/companion-module-zinc-oscpoint/blob/rebel-point/companion/HELP.md'
const DroidDownload = 'https://github.com/nisted/oscpoint-droid/releases/latest'

/** GitHub's anchor for a help heading */
function helpAnchor(heading) {
	return (
		'#' +
		heading
			.toLowerCase()
			.replace(/[^\p{L}\p{N}\s-]/gu, '')
			.trim()
			.replace(/\s/g, '-')
	)
}

/**
 * A small "More info" line naming a help section. Companion opens every link on the connection page in a new tab
 * and has no address for a module's help, so this points at the help at the bottom of the page instead of linking.
 */
function moreInfo(id, heading, width = 12) {
	return {
		type: 'static-text',
		id: `${id}_info`,
		label: '',
		width,
		value: `<i>More info: see <b>${heading}</b> in the help at the bottom of this page, or press <b>?</b> at the top of this panel.</i>`,
	}
}

/** The tickbox id for one network choice of a machine: m1_net_10_66_200, m1_net_full */
function netKey(slot, choice) {
	return `m${slot}_net_${choice === 'full' ? 'full' : choice.replace(/\.$/, '').replace(/\./g, '_')}`
}

/** The network choices shown for a machine: this computer's networks, a saved one not here, and Type the full IP */
function netOptions(config, slot, nets = localNetworks()) {
	const list = nets.map((n) => ({ id: n.prefix, label: `${n.prefix}…`, here: n }))
	const saved = config?.[`m${slot}_net`]
	if (saved && saved !== 'full' && saved !== 'none' && !list.some((c) => c.id === saved)) {
		list.push({ id: saved, label: `${saved}… (not on this computer)`, here: null })
	}
	list.push({ id: 'full', label: 'Type the full IP', here: null })
	return list
}

/**
 * Keep a machine's network tickboxes and its stored network in step. The tickboxes win when the page has them
 * (only one can be ticked; if a newly ticked one sits beside the old one, the new one wins).
 */
function syncNetTicks(config, slot) {
	const key = `m${slot}_net`
	const all = Object.keys(config).filter((k) => k.startsWith(`${key}_`) && typeof config[k] === 'boolean')
	if (all.length === 0) {
		for (const o of netOptions(config, slot)) config[netKey(slot, o.id)] = o.id === config[key]
		return
	}
	const ticked = all.filter((k) => config[k] === true)
	let pick = null
	if (ticked.length > 0) {
		const old = config[key] ? netKey(slot, config[key]) : ''
		const chosen = ticked.find((k) => k !== old) ?? ticked[0]
		pick = chosen === `${key}_full` ? 'full' : chosen.slice(key.length + 1).replace(/_/g, '.') + '.'
	}
	config[key] = pick ?? 'none'
	for (const k of all) config[k] = false
	if (pick) config[netKey(slot, pick)] = true
	for (const o of netOptions(config, slot)) if (config[netKey(slot, o.id)] === undefined) config[netKey(slot, o.id)] = false
}

/**
 * This computer's IPv4 networks, as the first three numbers ("10.66.200.") and the full address.
 * @returns {{prefix: string, address: string, name: string}[]}
 */
function localNetworks() {
	const out = []
	let ifaces = {}
	try {
		ifaces = require('node:os').networkInterfaces()
	} catch {
		return out
	}
	for (const [name, list] of Object.entries(ifaces)) {
		for (const a of list ?? []) {
			if (a.family !== 'IPv4' && a.family !== 4) continue
			if (a.internal) continue
			const parts = a.address.split('.')
			if (parts.length !== 4) continue
			const prefix = parts.slice(0, 3).join('.') + '.'
			if (!out.some((n) => n.prefix === prefix)) out.push({ prefix, address: a.address, name })
		}
	}
	return out
}

/** The IP a machine uses: found on the network, else network + last number, else the full IP typed */
function machineHost(config, slot) {
	// an IP set by the 'Set connection settings' action wins until Change back
	if (config?.[`m${slot}_host_set`] === true) return String(config?.[`m${slot}_host`] ?? '').trim()
	const found = slot <= DiscoverySlots ? config?.[`m${slot}_found`] : null
	if (found) {
		const text = String(found)
		const sep = text.lastIndexOf(':')
		return sep > 0 ? text.slice(0, sep) : text
	}
	const net = String(config?.[`m${slot}_net`] ?? 'full')
	if (net === 'none') return ''
	if (net !== 'full' && /^\d{1,3}\.\d{1,3}\.\d{1,3}\.$/.test(net)) {
		const last = String(config?.[`m${slot}_octet`] ?? '').trim()
		return /^\d{1,3}$/.test(last) && Number(last) <= 255 ? net + last : ''
	}
	return String(config?.[`m${slot}_host`] ?? '').trim()
}

function range(n) {
	return Array.from({ length: n }, (_, i) => i + 1)
}

/** Delay choices: a dropdown you can also type into (milliseconds) */
function delayChoices(withOwn) {
	const list = []
	if (withOwn) list.push({ id: 'own', label: "Each machine's own delay (connection page)" })
	list.push({ id: '0', label: '0 (no delay)' })
	for (let s = 1; s <= 10; s++) list.push({ id: String(s * 1000), label: `${s * 1000} (${s} second${s > 1 ? 's' : ''})` })
	return list
}

/**
 * Check a delay typed or picked: milliseconds, 0 or more, no upper limit.
 * @returns {{ok: true, ms: number} | {ok: false, why: string}}
 */
function parseDelay(value) {
	const text = String(value ?? '').trim()
	if (text === '') return { ok: false, why: 'is blank' }
	const lead = text.match(/^-?\d+(\.\d+)?/)
	if (!lead) return { ok: false, why: `"${text}" isn't a number of milliseconds` }
	const ms = Number(lead[0])
	if (!Number.isFinite(ms)) return { ok: false, why: `"${text}" isn't a number of milliseconds` }
	if (ms < 0) return { ok: false, why: `${text} is below 0` }
	return { ok: true, ms }
}

function machineCount(config) {
	const n = Math.floor(Number(config?.machine_count))
	return Number.isFinite(n) && n >= 1 ? Math.min(n, MaxCount) : DefaultMachineCount
}

function groupCount(config) {
	const n = Math.floor(Number(config?.group_count))
	return Number.isFinite(n) && n >= 0 ? Math.min(n, MaxCount) : DefaultGroupCount
}

function fixedName(slot) {
	return `ZOSCP${slot}`
}

function defaultMachineName(slot) {
	return DefaultNames[slot - 1] ?? `Backup ${slot - 1}`
}

function friendlyName(config, slot) {
	const name = String(config?.[`m${slot}_name`] ?? '').trim()
	return name === '' ? defaultMachineName(slot) : name
}

/** "ZOSCP2 Backup" */
function machineLabel(config, slot) {
	return `${fixedName(slot)} ${friendlyName(config, slot)}`
}

function groupName(config, g) {
	const name = String(config?.[`g${g}_name`] ?? '').trim()
	return name === '' ? `Group ${g}` : name
}

function slotFromText(part) {
	const n = Number(String(part).replace(/^ZOSCP/i, ''))
	return Number.isInteger(n) ? n : NaN
}

/** The machines in a group, in priority order, from the typed slot numbers ("1, 2, 3") */
function groupMembers(config, g) {
	const text = String(config?.[`g${g}_members`] ?? '')
	const count = machineCount(config)
	const out = []
	for (const part of text.split(/[\s,;]+/)) {
		if (part === '') continue
		const n = slotFromText(part)
		if (n >= 1 && n <= count && !out.includes(n)) out.push(n)
	}
	return out
}

/** Slot numbers typed in a group that aren't machines on this connection */
function groupMemberProblems(config, g) {
	const text = String(config?.[`g${g}_members`] ?? '')
	const count = machineCount(config)
	return text
		.split(/[\s,;]+/)
		.filter((p) => p !== '')
		.filter((p) => {
			const n = slotFromText(p)
			return !(n >= 1 && n <= count)
		})
}

/** Whether a machine uses its own remote port / OSCPoint Droid port / timeout */
function ownSettings(config, slot) {
	return config?.[`m${slot}_own`] === true
}

/** Whether a machine listens for its feedback on its own port */
function ownPort(config, slot) {
	return config?.[`m${slot}_own_port`] === true
}

function num(v, fallback) {
	const n = Number(v)
	return Number.isFinite(n) ? n : fallback
}

/**
 * The settings one machine uses, in the shape the original single-machine code expects
 * (remotehost, remoteport, localport, heartbeatTimeout, helperPort).
 */
function machineSettings(config, slot) {
	const own = ownSettings(config, slot)
	const pick = (shared, mine) => num(own ? config?.[mine] : config?.[shared], Defaults[shared])
	return {
		slot,
		remotehost: machineHost(config, slot),
		remoteport: pick('remote_port', `m${slot}_remote_port`),
		helperPort: pick('helper_port', `m${slot}_helper_port`),
		heartbeatTimeout: pick('heartbeat', `m${slot}_heartbeat`),
		localport: ownPort(config, slot)
			? num(config?.[`m${slot}_listen_port`], Defaults.listen_port)
			: num(config?.listen_port, Defaults.listen_port),
	}
}

function machineDelay(config, slot) {
	const parsed = parseDelay(config?.[`m${slot}_delay`] ?? '0')
	return parsed.ok ? parsed.ms : 0
}

// ---------------------------------------------------------------------------------------------
// Fields the 'Set connection settings' action can change

const portHint = 'A port number, 1 to 65535.'

const GlobalSettable = [
	{ id: 'default_group', label: 'Default group', hint: 'A group name, "All", or a group number.' },
	{ id: 'legacy_target', label: 'Older buttons go to', hint: '"machine 1" or "default group".' },
	{ id: 'listen_port', label: 'Feedback port (every machine)', hint: portHint, kind: 'port' },
	{ id: 'remote_port', label: 'Remote port (every machine)', hint: portHint, kind: 'port' },
	{ id: 'helper_port', label: 'OSCPoint Droid port (every machine)', hint: 'A port number, 0 to 65535 (0 = not used).', kind: 'port0' },
	{ id: 'heartbeat', label: 'Connection timeout, seconds (every machine)', hint: 'Whole seconds, 0 to 120 (0 = off).', kind: 'timeout' },
]

const MachineSettable = [
	{ key: 'name', label: 'Name', hint: 'Any text, e.g. Main or Backup.', kind: 'text' },
	{ key: 'host', label: 'Remote IP', hint: 'An IPv4 address or host name.', kind: 'host' },
	{ key: 'delay', label: 'Delay time (ms)', hint: 'Milliseconds, 0 or more.', kind: 'delay' },
	{ key: 'own_port', label: 'Own feedback port', hint: 'on or off.', kind: 'onoff' },
	{ key: 'listen_port', label: 'Own feedback port number', hint: portHint, kind: 'port' },
	{ key: 'own', label: 'Own remote port / OSCPoint Droid port / timeout', hint: 'on or off.', kind: 'onoff' },
	{ key: 'remote_port', label: 'Own remote port', hint: portHint, kind: 'port' },
	{ key: 'helper_port', label: 'Own OSCPoint Droid port', hint: 'A port number, 0 to 65535 (0 = not used).', kind: 'port0' },
	{ key: 'heartbeat', label: 'Own connection timeout, seconds', hint: 'Whole seconds, 0 to 120 (0 = off).', kind: 'timeout' },
]

/** Every field the action can change, with its label and a hint about values */
function settableFields(config) {
	const out = GlobalSettable.map((f) => ({ ...f }))
	for (let slot = 1; slot <= machineCount(config); slot++) {
		for (const f of MachineSettable) {
			out.push({ id: `m${slot}_${f.key}`, label: `${fixedName(slot)} ${f.label}`, hint: f.hint, kind: f.kind, slot, key: f.key })
		}
	}
	return out
}

const setId = (id) => `${id}_set`
const changeBackId = (id) => `${id}_back`
const SavedId = 'action_saved'

function onOff(text) {
	const t = text.toLowerCase()
	if (['on', 'yes', 'true', '1'].includes(t)) return { ok: true, value: true }
	if (['off', 'no', 'false', '0'].includes(t)) return { ok: true, value: false }
	return { ok: false, why: 'needs on or off' }
}

function wholeIn(t, min, max) {
	if (!/^\d+$/.test(t)) return null
	const n = Number(t)
	return n >= min && n <= max ? n : null
}

/** 'all', 'g1'... from a typed group: "All", a group number or a group name */
function findGroup(config, text) {
	const t = String(text ?? '').trim()
	if (t === '' || t.toLowerCase() === 'all') return 'all'
	const n = Number(t.replace(/^g/i, ''))
	if (Number.isInteger(n) && n >= 1 && n <= groupCount(config)) return `g${n}`
	for (let g = 1; g <= groupCount(config); g++) {
		if (groupName(config, g).toLowerCase() === t.toLowerCase()) return `g${g}`
	}
	return null
}

/** Check a value given to the action for one field; return what the config holds */
function parseSetting(config, field, text) {
	const t = text.trim()
	switch (field.kind) {
		case 'text':
			return { ok: true, value: t }
		case 'host':
			return /^[A-Za-z0-9.:%_-]+$/.test(t) ? { ok: true, value: t } : { ok: false, why: 'needs an IP address or host name' }
		case 'port': {
			const n = wholeIn(t, 1, 65535)
			return n === null ? { ok: false, why: 'needs a whole number from 1 to 65535' } : { ok: true, value: n }
		}
		case 'port0': {
			const n = wholeIn(t, 0, 65535)
			return n === null ? { ok: false, why: 'needs a whole number from 0 to 65535' } : { ok: true, value: n }
		}
		case 'timeout': {
			const n = wholeIn(t, 0, 120)
			return n === null ? { ok: false, why: 'needs a whole number of seconds from 0 to 120' } : { ok: true, value: n }
		}
		case 'delay': {
			const d = parseDelay(t)
			return d.ok ? { ok: true, value: String(d.ms) } : { ok: false, why: `needs milliseconds, 0 or more (${d.why})` }
		}
		case 'onoff':
			return onOff(t)
	}
	switch (field.id) {
		case 'default_group': {
			const g = findGroup(config, t)
			return g === null ? { ok: false, why: 'needs a group name, "All" or a group number' } : { ok: true, value: g }
		}
		case 'legacy_target': {
			const l = t.toLowerCase().replace(/\s+/g, '')
			if (['machine1', 'm1', '1', 'zoscp1'].includes(l)) return { ok: true, value: 'm1' }
			if (['defaultgroup', 'default', 'group'].includes(l)) return { ok: true, value: 'default' }
			return { ok: false, why: 'needs "machine 1" or "default group"' }
		}
	}
	return { ok: false, why: "can't be set" }
}

function savedValues(config) {
	try {
		const parsed = JSON.parse(config?.[SavedId] ?? '{}')
		return parsed && typeof parsed === 'object' ? parsed : {}
	} catch {
		return {}
	}
}

function storeSaved(config, saved) {
	if (Object.keys(saved).length > 0) config[SavedId] = JSON.stringify(saved)
	else delete config[SavedId]
}

/**
 * A config just saved from the connection page. A field the action has set keeps the action's
 * value unless its Change back switch is on; Change back brings back what was typed before.
 * @returns whether newConfig was changed (so it must be saved back)
 */
function applyConnectionPage(oldConfig, newConfig) {
	const before = JSON.stringify(newConfig)
	const saved = savedValues(oldConfig)
	for (const field of settableFields(newConfig)) {
		const id = field.id
		const owned = oldConfig?.[setId(id)] === true
		if (owned && newConfig[changeBackId(id)] === true) {
			if (id in saved) {
				if (saved[id] === null) delete newConfig[id]
				else newConfig[id] = saved[id]
			}
			delete saved[id]
			newConfig[setId(id)] = false
		} else if (owned) {
			newConfig[id] = oldConfig[id]
			newConfig[setId(id)] = true
		} else {
			newConfig[setId(id)] = false
		}
		newConfig[changeBackId(id)] = false
	}
	storeSaved(newConfig, saved)
	return JSON.stringify(newConfig) !== before
}

/**
 * Values from the 'Set connection settings' action. Blank = leave alone; values that
 * don't fit are skipped and reported through warn.
 * @returns the new config, or null if nothing changed
 */
function applyActionSettings(config, values, warn) {
	const next = { ...config }
	const saved = savedValues(config)
	let changed = false
	for (const field of settableFields(config)) {
		const text = String(values[field.id] ?? '').trim()
		if (text === '') continue
		const parsed = parseSetting(config, field, text)
		if (!parsed.ok) {
			warn(`Set connection settings: "${field.label}" ${parsed.why}, and "${text}" isn't. Left it as it was.`)
			continue
		}
		if (JSON.stringify(next[field.id]) === JSON.stringify(parsed.value) && next[setId(field.id)] === true) continue
		if (next[setId(field.id)] !== true) {
			saved[field.id] = config[field.id] ?? null
			next[setId(field.id)] = true
			changed = true
		}
		if (JSON.stringify(next[field.id]) !== JSON.stringify(parsed.value)) {
			next[field.id] = parsed.value
			changed = true
		}
	}
	if (!changed) return null
	storeSaved(next, saved)
	return next
}

/** What a field shows while an action has set it */
function shownValue(config, id) {
	const v = config?.[id]
	if (v === true) return 'on'
	if (v === false) return 'off'
	if (v === undefined || v === null || v === '') return 'blank'
	if ((id === 'helper_port' || id.endsWith('_helper_port')) && Number(v) === 0) return '0 (not used)'
	if ((id === 'heartbeat' || id.endsWith('_heartbeat')) && Number(v) === 0) return '0 (off)'
	return String(v)
}

/** A field the action can take over: hidden while set, with a line showing the value and a Change back switch */
function lockable(config, field) {
	const set = setId(field.id)
	const visible = field.isVisibleExpression
	const when = (expr) => (visible === undefined ? expr : `(${visible}) && ${expr}`)
	return [
		{ ...field, isVisibleExpression: when(`!$(options:${set})`) },
		{
			type: 'static-text',
			id: `${field.id}_locked`,
			label: field.label,
			width: Math.max(3, (field.width ?? 12) - 3),
			value: `${shownValue(config, field.id)} <i>(set by an action)</i>`,
			isVisibleExpression: when(`$(options:${set})`),
		},
		{
			type: 'checkbox',
			id: changeBackId(field.id),
			label: 'Change back',
			width: 3,
			default: false,
			tooltip:
				"This setting was changed by a 'Set connection settings' action. Switch this on and Save to go back to the value " +
				'that was here before the action changed it. Default: off.',
			isVisibleExpression: when(`$(options:${set})`),
		},
		{
			type: 'checkbox',
			id: set,
			label: 'Set by an action',
			width: 3,
			default: false,
			isVisibleExpression: 'false',
		},
	]
}

function groupChoices(config) {
	const out = []
	for (let g = 1; g <= groupCount(config); g++) out.push({ id: `g${g}`, label: `Group: ${groupName(config, g)}` })
	return out
}

/** The help text (generated from companion/HELP.md by tools/sync-help.cjs) */
function helpText() {
	try {
		return require('./help-text')
	} catch {
		return ''
	}
}

/** The full-IP field: shown when typing the full IP; its "set by an action" line shows whatever the network setting is */
function hostFields(config, field) {
	const [input, locked, back, set] = lockable(config, field)
	const by = `$(options:${field.id}_set)`
	return [input, { ...locked, isVisibleExpression: by }, { ...back, isVisibleExpression: by }, set]
}

/**
 * A row of tickboxes, one per network choice, that work like radio buttons: ticking one hides the others
 * (Companion has no radio-button field). Unticking it brings them all back.
 */
function netTickboxes(config, slot, nets, manual) {
	const options = netOptions(config, slot, nets)
	const ids = options.map((o) => netKey(slot, o.id))
	const fields = [
		{
			type: 'static-text',
			id: `m${slot}_net_head`,
			width: 12,
			label: 'Network',
			value: "Tick the network the PowerPoint machine is on (this computer's networks, first three numbers of the IP), then type its last number. Or tick Type the full IP.",
			isVisibleExpression: manual,
		},
	]
	options.forEach((o, i) => {
		const others = ids.filter((_, j) => j !== i).map((id) => `!$(options:${id})`)
		const alone = others.length ? others.join(' && ') : 'true'
		fields.push({
			type: 'checkbox',
			id: ids[i],
			label: o.label,
			width: 3,
			default: false,
			isVisibleExpression: manual === undefined ? alone : `(${manual}) && ${alone}`,
			tooltip:
				o.id === 'full'
					? 'Tick to type the whole IP address (or host name) of the PowerPoint machine. Ticking it hides the other choices; untick to see them again. Default: off.'
					: o.here
						? `Tick if the PowerPoint machine is on ${o.id}… (this computer is ${o.here.address} on ${o.here.name}), then type the last number. Ticking it hides the other choices; untick to see them again. Default: off.`
						: "A network saved earlier that this computer isn't on. Untick it to pick another. Default: off.",
		})
	})
	return fields
}

/** The connection page */
function GetConfigFields(config) {
	const mCount = machineCount(config)
	const gCount = groupCount(config)
	const multi = '$(options:machine_count) > 1'
	const nets = localNetworks()
	const here = nets.length
		? nets.map((n) => `<b>${n.address}</b> (${n.name})`).join(', ')
		: 'no network found on this computer'
	const fields = [
		{
			type: 'static-text',
			id: 'important-line',
			width: 12,
			label: 'OSCPoint lets you drive and keep an eye on PowerPoint on Windows, all over OSC.',
			value:
				`First things first: each PowerPoint machine needs the free OSCPoint add-in installed. Grab it here: <a href='https://oscpoint.com/donate' target="_blank">https://oscpoint.com/</a><br/>` +
				'One connection runs one PowerPoint machine, or as many as you like: a main, a backup, a spare. Each one is a <b>machine</b> with a ' +
				'fixed name (ZOSCP1, ZOSCP2...) that its variables use, and a name of your own (Main, Backup...) shown everywhere else. ' +
				'With more than one, machines go in <b>groups</b> in priority order: a button fires the top connected machine straight away and the ' +
				'others after their delay; if the top one goes quiet, the next connected one steps up. The full help is at the bottom of this page.',
		},
		{
			type: 'static-text',
			id: 'local-ips',
			width: 12,
			label: 'This Companion computer',
			value: `Send OSCPoint feedback here: ${here}. Set this IP and the feedback port below on each PowerPoint machine's OSCPoint ribbon tab.`,
		},
		{
			type: 'static-text',
			id: 'set-by-action-line',
			width: 12,
			label: 'Changing these from a button, a trigger or a variable',
			value:
				'Use the <b>Set connection settings</b> action. Anything it changes shows up here as <i>set by an action</i>, with a ' +
				'<b>Change back</b> switch to put back what was here before.',
		},
		moreInfo('set-by-action', 'Changing the connection from a button, a trigger or a variable'),
		{
			type: 'number',
			id: 'machine_count',
			label: 'Number of PowerPoint machines',
			width: 6,
			min: 1,
			max: MaxCount,
			default: DefaultMachineCount,
			tooltip:
				'How many PowerPoint machines this connection talks to: 1 or more, default 3 (the field stops at 9999). With 1, only the ' +
				'settings a single machine needs are shown. Raise it, Save, then close and reopen this page to see the new machines. ' +
				'Lowering it drops the last machines; their settings are kept in case you raise it again.',
		},
		{
			type: 'number',
			id: 'group_count',
			label: 'Number of groups',
			width: 6,
			min: 0,
			max: MaxCount,
			default: DefaultGroupCount,
			isVisibleExpression: multi,
			tooltip:
				'How many groups of machines you want, as well as the built-in group "All": 0 or more, default 1. Raise it, Save, then ' +
				'close and reopen this page to see the new groups.',
		},
		moreInfo('machines', 'Machines, groups and targets', 12),
		...lockable(config, {
			type: 'dropdown',
			id: 'default_group',
			label: 'Default group',
			width: 6,
			default: 'all',
			isVisibleExpression: multi,
			choices: [{ id: 'all', label: 'All (every machine, in slot order)' }, ...groupChoices(config)],
			tooltip:
				'Where an action or feedback goes when its Target is "Default group", and the machine the main variables follow (its top ' +
				'connected machine). Default: All (top = the lowest-numbered connected machine).',
		}),
		...lockable(config, {
			type: 'dropdown',
			id: 'legacy_target',
			label: 'Older buttons go to',
			width: 6,
			default: 'm1',
			isVisibleExpression: multi,
			choices: [
				{ id: 'm1', label: 'Machine 1 (ZOSCP1) only' },
				{ id: 'default', label: 'The default group' },
			],
			tooltip:
				'Buttons made before this version have no Target. They go to machine 1 (default), as they always did, or to the default ' +
				'group if you pick that. Their Target field shows "Older button: as the connection page says".',
		}),
		{
			type: 'static-text',
			id: 'shared_head',
			width: 12,
			label: 'Ports and timeout',
			value: '<hr/>Used by every machine, unless a machine has its own switched on in its section below.',
		},
		...lockable(config, {
			type: 'number',
			id: 'listen_port',
			label: 'Feedback port (default 35550)',
			width: 6,
			min: 1,
			max: 65535,
			default: Defaults.listen_port,
			tooltip:
				'The port this connection listens on for feedback from OSCPoint and OSCPoint Droid, 1 to 65535, default 35550. Set each ' +
				"PowerPoint machine's OSCPoint ribbon to send feedback to this computer's IP (shown above) on this port. Machines are told " +
				'apart by their IP address.',
		}),
		...lockable(config, {
			type: 'number',
			id: 'remote_port',
			label: 'Remote port (default 35551)',
			width: 6,
			min: 1,
			max: 65535,
			default: Defaults.remote_port,
			tooltip:
				"OSCPoint's listening port on each PowerPoint machine, 1 to 65535, default 35551. Set in PowerPoint on the OSCPoint ribbon tab.",
		}),
		...lockable(config, {
			type: 'number',
			id: 'helper_port',
			label: 'OSCPoint Droid port (0 = not used, default 35553)',
			width: 6,
			min: 0,
			max: 65535,
			default: Defaults.helper_port,
			tooltip:
				'Port of OSCPoint Droid, the optional Windows app on each PowerPoint machine (custom shows, go to build, notes scroll and ' +
				'size, VT timer, found on the network), 0 to 65535, default 35553. It replies on the feedback port. 0 = not used.',
		}),
		...lockable(config, {
			type: 'number',
			id: 'heartbeat',
			label: 'Connection timeout, seconds (0 = off, default 10)',
			width: 6,
			min: 0,
			max: 120,
			default: Defaults.heartbeat,
			tooltip:
				'A machine only shows as connected once OSCPoint actually replies. If nothing is heard for this many seconds (0 to 120, ' +
				'default 10) it shows as offline (and, with several machines, the next one in its group steps up). Needs OSC feedbacks ' +
				'switched on in OSCPoint. 0 = off: a machine counts as connected as soon as it has an IP.',
		}),
		moreInfo('ports', 'Ports'),
		moreInfo('droid', 'OSCPoint Droid: the optional extra'),
	]

	for (let g = 1; g <= gCount; g++) {
		const problems = groupMemberProblems(config, g)
		fields.push(
			{
				type: 'static-text',
				id: `g${g}_head`,
				width: 12,
				label: `Group ${g}: ${groupName(config, g)}`,
				isVisibleExpression: multi,
				value:
					'<hr/>' + (problems.length === 0 ? '' : `<b>Not machines on this connection, left out:</b> ${problems.join(', ')}`),
			},
			{
				type: 'textinput',
				id: `g${g}_name`,
				label: 'Group name',
				width: 4,
				default: g === 1 ? 'Show' : `Group ${g}`,
				isVisibleExpression: multi,
				tooltip: 'Any name, shown in the Target dropdowns (e.g. Show, Side screens). Default: Show for group 1, else Group N.',
			},
			{
				type: 'textinput',
				id: `g${g}_members`,
				label: 'Machines, in priority order',
				width: 8,
				default: g === 1 ? '1, 2' : '',
				isVisibleExpression: multi,
				tooltip:
					'Machine slot numbers, highest priority first, separated by commas: "1, 2" means ZOSCP1 is the top machine and ZOSCP2 ' +
					"steps up when ZOSCP1 goes quiet. Numbers that aren't machines are left out and shown above. Default for group 1: 1, 2.",
			},
		)
	}

	for (let slot = 1; slot <= mCount; slot++) {
		const p = (k) => `m${slot}_${k}`
		const fixed = fixedName(slot)
		const discover = slot <= DiscoverySlots
		const byAction = `$(options:${p('host_set')})`
		const manual = discover ? `!$(options:${p('found')}) && !${byAction}` : `!${byAction}`
		const and = (a, b) => (a === undefined ? b : `(${a}) && ${b}`)
		const prefixes = netOptions(config, slot, nets).filter((o) => o.id !== 'full')
		const prefixTicked = prefixes.length ? prefixes.map((o) => `$(options:${netKey(slot, o.id)})`).join(' || ') : 'false'
		fields.push({
			type: 'static-text',
			id: p('head'),
			width: 12,
			label: `━━━━━  Machine ${fixed} · ${friendlyName(config, slot)}  ━━━━━`,
			value: `<hr/>Variables for this machine start with <b>${fixed.toLowerCase()}_</b>, e.g. $(…:${fixed.toLowerCase()}_currentSlide).`,
		})
		fields.push(
			...lockable(config, {
				type: 'textinput',
				id: p('name'),
				label: 'Name',
				width: 6,
				default: defaultMachineName(slot),
				tooltip:
					`A name of your own for ${fixed}, e.g. Main, Backup, Spare. Shown in dropdowns, the Target field, logs and status. ` +
					`Renaming breaks nothing: buttons and variables use the fixed name ${fixed}. Default: ${defaultMachineName(slot)}.`,
			}),
		)
		if (discover) {
			fields.push({
				type: 'bonjour-device',
				id: p('found'),
				label: 'PowerPoint machine (found on the network)',
				width: 6,
				isVisibleExpression: `!${byAction}`,
				tooltip:
					'PowerPoint machines running OSCPoint Droid announce themselves on the network and are listed here: pick one and its ' +
					'IP is used. Manual (default): set the IP below. A machine without OSCPoint Droid is not listed; type its IP instead. ' +
					`Only machines 1 to ${DiscoverySlots} have this list.`,
			})
		} else {
			fields.push({
				type: 'static-text',
				id: p('nofound'),
				width: 6,
				label: 'PowerPoint machine',
				value: `Set the IP below (the "found on the network" list is on machines 1 to ${DiscoverySlots} only).`,
			})
		}
		fields.push(
			...netTickboxes(config, slot, nets, manual),
			{
				type: 'textinput',
				id: p('octet'),
				label: 'Last number of the IP',
				width: 6,
				default: '',
				isVisibleExpression: and(manual, `(${prefixTicked})`),
				tooltip: 'The last number of the PowerPoint machine\'s IP, 0 to 255 (e.g. 21 for 10.66.200.21). Blank (default): this machine is not used.',
			},
			...hostFields(config, {
				type: 'textinput',
				id: p('host'),
				label: 'Remote IP',
				width: 6,
				default: '',
				isVisibleExpression: and(manual, `$(options:${netKey(slot, 'full')})`),
				tooltip:
					'The full IP address (or host name) of this PowerPoint machine, running OSCPoint and, if used, OSCPoint Droid. ' +
					'Blank (default): this machine is not used.',
			}),
			moreInfo(p('ip'), 'Setting each machine\'s IP'),
			...lockable(config, {
				type: 'dropdown',
				id: p('delay'),
				label: 'Delay time (ms)',
				width: 6,
				default: '0',
				allowCustom: true,
				isVisibleExpression: multi,
				choices: delayChoices(false),
				tooltip:
					'How long after a button press this machine fires, in milliseconds, when it is not the top connected machine of the ' +
					'group the button targets (the top one always fires straight away). Pick one or type any number: 0 or more, no upper ' +
					'limit. Negative numbers and text are not accepted (logged, and 0 is used). Default: 0 (no delay). Each action can override it.',
			}),
			{
				type: 'static-text',
				id: p('spacer'),
				width: 6,
				label: '',
				value: '',
				isVisibleExpression: multi,
			},
			...lockable(config, {
				type: 'checkbox',
				id: p('own_port'),
				label: 'Own feedback port',
				width: 6,
				default: false,
				isVisibleExpression: multi,
				tooltip:
					'Off (default): this machine sends its feedback to the shared feedback port above. On: it uses its own port, set below.',
			}),
			...lockable(config, {
				type: 'number',
				id: p('listen_port'),
				label: 'Feedback port',
				width: 6,
				min: 1,
				max: 65535,
				default: Defaults.listen_port + 2 * slot,
				isVisibleExpression: `${multi} && $(options:${p('own_port')})`,
				tooltip:
					"This machine's own feedback port, 1 to 65535. Set the same port on this machine's OSCPoint ribbon. " +
					`Default: ${Defaults.listen_port + 2 * slot}.`,
			}),
			...lockable(config, {
				type: 'checkbox',
				id: p('own'),
				label: 'Own remote port / OSCPoint Droid port / timeout',
				width: 12,
				default: false,
				isVisibleExpression: multi,
				tooltip: 'Off (default): this machine uses the ports and timeout above. On: it uses the three below instead.',
			}),
			...lockable(config, {
				type: 'number',
				id: p('remote_port'),
				label: 'Remote port',
				width: 4,
				min: 1,
				max: 65535,
				default: Defaults.remote_port,
				isVisibleExpression: `${multi} && $(options:${p('own')})`,
				tooltip: "OSCPoint's listening port on this machine, 1 to 65535. Default: 35551.",
			}),
			...lockable(config, {
				type: 'number',
				id: p('helper_port'),
				label: 'OSCPoint Droid port',
				width: 4,
				min: 0,
				max: 65535,
				default: Defaults.helper_port,
				isVisibleExpression: `${multi} && $(options:${p('own')})`,
				tooltip: "OSCPoint Droid's port on this machine, 0 to 65535 (0 = not used). Default: 35553.",
			}),
			...lockable(config, {
				type: 'number',
				id: p('heartbeat'),
				label: 'Connection timeout (s)',
				width: 4,
				min: 0,
				max: 120,
				default: Defaults.heartbeat,
				isVisibleExpression: `${multi} && $(options:${p('own')})`,
				tooltip: 'Seconds of silence before this machine shows as offline, 0 to 120 (0 = off). Default: 10.',
			}),
		)
	}

	fields.push(
		{
			type: 'static-text',
			id: 'crew',
			width: 12,
			label: "Psst. This one's got mates. 🍹",
			value: '<hr/>' + CrewNotice,
		},
		{
			type: 'static-text',
			id: 'help_all',
			width: 12,
			label: 'Help',
			value: '<hr/>' + helpText(),
		},
	)
	return fields
}

/**
 * Fill in anything missing and tidy what's there, so the rest of the module can trust the config.
 * Settings for machines and groups beyond the counts are kept (in case the count goes up again).
 */
function validateConfig(config) {
	config.machine_count = machineCount(config)
	config.group_count = groupCount(config)
	if (config.default_group === undefined) config.default_group = 'all'
	if (config.legacy_target === undefined) config.legacy_target = 'm1'
	for (const k of Object.keys(Defaults)) if (config[k] === undefined) config[k] = Defaults[k]
	for (let g = 1; g <= config.group_count; g++) {
		if (config[`g${g}_name`] === undefined) config[`g${g}_name`] = g === 1 ? 'Show' : `Group ${g}`
		if (config[`g${g}_members`] === undefined) config[`g${g}_members`] = g === 1 ? '1, 2' : ''
	}
	for (let slot = 1; slot <= config.machine_count; slot++) {
		const p = (k) => `m${slot}_${k}`
		if (config[p('name')] === undefined) config[p('name')] = defaultMachineName(slot)
		if (config[p('host')] === undefined) config[p('host')] = ''
		if (config[p('net')] === undefined) {
			// a machine set up before the network list keeps its full IP; a new one starts on this computer's first network
			const first = localNetworks()[0]?.prefix
			config[p('net')] = config[p('host')] !== '' || !first ? 'full' : first
		}
		syncNetTicks(config, slot)
		if (config[p('octet')] === undefined) config[p('octet')] = ''
		if (config[p('delay')] === undefined || config[p('delay')] === null || String(config[p('delay')]).trim() === '') config[p('delay')] = '0'
		if (config[p('own_port')] === undefined) config[p('own_port')] = false
		if (config[p('listen_port')] === undefined) config[p('listen_port')] = Defaults.listen_port + 2 * slot
		if (config[p('own')] === undefined) config[p('own')] = false
		if (config[p('remote_port')] === undefined) config[p('remote_port')] = Defaults.remote_port
		if (config[p('helper_port')] === undefined) config[p('helper_port')] = Defaults.helper_port
		if (config[p('heartbeat')] === undefined) config[p('heartbeat')] = Defaults.heartbeat
	}
	if (findGroup(config, config.default_group) === null) config.default_group = 'all'
	return config
}

/**
 * The single-machine config (before this version) becomes machine 1 (ZOSCP1).
 * Old "Can be set by the action" ticks become "set by an action" with the old snapshot as the
 * value Change back returns to.
 * @returns whether the config was changed
 */
function moveConfigToMachine1(config) {
	if (!config || config.machine_count !== undefined) return false
	const oldSnaps = config.settingSnapshots && typeof config.settingSnapshots === 'object' ? config.settingSnapshots : {}
	const map = {
		remotehost: 'm1_host',
		remoteport: 'remote_port',
		localport: 'listen_port',
		heartbeatTimeout: 'heartbeat',
		helperPort: 'helper_port',
	}
	const saved = {}
	for (const [from, to] of Object.entries(map)) {
		if (config[from] !== undefined) {
			config[to] = ['remotehost'].includes(from) ? String(config[from]) : num(config[from], Defaults[to])
		}
		if (config[`allowSet_${from}`] === true) {
			config[setId(to)] = true
			if (from in oldSnaps) {
				const v = oldSnaps[from]
				saved[to] = from === 'remotehost' ? String(v) : num(v, Defaults[to])
			}
		}
		delete config[from]
		delete config[`allowSet_${from}`]
	}
	delete config.settingSnapshots
	if (Object.keys(saved).length) config[SavedId] = JSON.stringify(saved)
	config.m1_net = 'full' // the IP typed before stays as typed
	config.machine_count = DefaultMachineCount
	config.group_count = DefaultGroupCount
	config.legacy_target = 'm1'
	config.default_group = 'all'
	return true
}

module.exports = {
	netKey,
	netOptions,
	syncNetTicks,
	DiscoverySlots,
	DroidDownload,
	HelpUrl,
	helpAnchor,
	localNetworks,
	machineHost,
	CrewNotice,
	Defaults,
	DefaultMachineCount,
	MaxCount,
	GetConfigFields,
	applyActionSettings,
	applyConnectionPage,
	defaultMachineName,
	delayChoices,
	findGroup,
	fixedName,
	friendlyName,
	groupChoices,
	groupCount,
	groupMemberProblems,
	groupMembers,
	groupName,
	machineCount,
	machineDelay,
	machineLabel,
	machineSettings,
	moveConfigToMachine1,
	ownPort,
	ownSettings,
	parseDelay,
	parseSetting,
	range,
	settableFields,
	validateConfig,
}
