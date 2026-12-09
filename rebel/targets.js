// OSCPoint Rebel: which machines an action or feedback goes to, and when (as the QLab Rebel).
const {
	findGroup,
	friendlyName,
	groupChoices,
	groupCount,
	groupMembers,
	groupName,
	machineCount,
	machineDelay,
	machineLabel,
	parseDelay,
	range,
} = require('./config')

/** The Target dropdown on every action and feedback */
function targetChoices(config) {
	return [
		{ id: 'default', label: 'Default group (connection page)' },
		{ id: 'all', label: 'All machines' },
		...groupChoices(config),
		...range(machineCount(config)).map((slot) => ({ id: `m${slot}`, label: `Machine: ${machineLabel(config, slot)}` })),
		{ id: 'legacy', label: 'Older button: as the connection page says' },
	]
}

/**
 * What a Target value means: machine slots, highest priority first.
 * Takes the dropdown ids and, typed or from an expression: a group name, "All", a machine's
 * fixed name (ZOSCP2), its own name (Backup) or a slot number.
 * @returns {{slots: number[], label: string} | null} null if the value matches nothing
 */
function resolveTarget(config, value) {
	const v = String(value ?? '').trim()
	if (v === '' || v === 'legacy') {
		return config.legacy_target === 'default'
			? resolveTarget(config, 'default')
			: { slots: [1], label: machineLabel(config, 1) }
	}
	if (v === 'default') return resolveTarget(config, findGroup(config, config.default_group) ?? 'all')
	if (v.toLowerCase() === 'all') return { slots: range(machineCount(config)), label: 'All' }
	const gm = /^g(\d+)$/.exec(v)
	if (gm) {
		const g = Number(gm[1])
		return g >= 1 && g <= groupCount(config) ? { slots: groupMembers(config, g), label: groupName(config, g) } : null
	}
	const mm = /^(?:m|ZOSCP)(\d+)$/i.exec(v) ?? /^(\d+)$/.exec(v)
	if (mm) {
		const slot = Number(mm[1])
		return slot >= 1 && slot <= machineCount(config) ? { slots: [slot], label: machineLabel(config, slot) } : null
	}
	for (let g = 1; g <= groupCount(config); g++) {
		if (groupName(config, g).toLowerCase() === v.toLowerCase()) return { slots: groupMembers(config, g), label: groupName(config, g) }
	}
	for (let slot = 1; slot <= machineCount(config); slot++) {
		if (friendlyName(config, slot).toLowerCase() === v.toLowerCase()) return { slots: [slot], label: machineLabel(config, slot) }
	}
	return null
}

/**
 * When each machine fires for one button press. The top connected machine fires straight away;
 * every other connected machine after its delay (the action's override, or its own). Offline
 * machines are left out.
 * @returns {{slot: number, ms: number}[]}
 */
function firingPlan(config, isConnected, targetValue, delayValue, log) {
	const target = resolveTarget(config, targetValue)
	if (target === null) {
		log('warn', `Target "${targetValue}" isn't a group or machine on this connection; nothing sent.`)
		return []
	}
	let override = null
	const d = String(delayValue ?? 'own').trim()
	if (d !== '' && d !== 'own') {
		const parsed = parseDelay(d)
		if (parsed.ok) override = parsed.ms
		else log('warn', `Delay time (ms) ${parsed.why}; each machine's own delay used instead.`)
	}
	const connected = target.slots.filter((slot) => isConnected(slot))
	if (connected.length === 0) {
		log('info', `Nothing sent: no machine in ${target.label} is connected.`)
		return []
	}
	return connected.map((slot, i) => ({ slot, ms: i === 0 ? 0 : (override ?? machineDelay(config, slot)) }))
}

/** The machine a feedback or the main variables follow: the top connected one, else the top one */
function followSlot(config, isConnected, targetValue) {
	const target = resolveTarget(config, targetValue) ?? resolveTarget(config, 'default')
	if (!target || target.slots.length === 0) return 0
	return target.slots.find((slot) => isConnected(slot)) ?? target.slots[0]
}

/** For each group (and All), its top connected machine slot, or 0 */
function groupTops(config, isConnected) {
	const out = { all: range(machineCount(config)).find((s) => isConnected(s)) ?? 0 }
	for (let g = 1; g <= groupCount(config); g++) out[`g${g}`] = groupMembers(config, g).find((s) => isConnected(s)) ?? 0
	return out
}

module.exports = { targetChoices, resolveTarget, firingPlan, followSlot, groupTops }
