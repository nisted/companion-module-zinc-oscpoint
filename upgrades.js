// OSCPoint Rebel upgrade scripts. Once added, a script stays: Companion runs each one once.
const { moveConfigToMachine1 } = require('./rebel/config')

const val = (o) => (o !== null && typeof o === 'object' && 'isExpression' in o ? o.value : o)
const wrap = (v) => ({ value: v, isExpression: false })

/** The old "Connection: set settings" option ids and where they live now */
const OldSetSettings = {
	remotehost: 'm1_host',
	remoteport: 'remote_port',
	localport: 'listen_port',
	heartbeatTimeout: 'heartbeat',
	helperPort: 'helper_port',
}

let defaultsCache = null
function defaults() {
	// main.js requires this file, so load it only when the script runs
	if (!defaultsCache) defaultsCache = require('./main').allOptionDefaults()
	return defaultsCache
}

/**
 * OSCPoint Rebel 3.0: the single PowerPoint machine becomes machine 1 (ZOSCP1); every existing
 * action and feedback gets Target "Older button: as the connection page says" and Delay "each
 * machine's own", so it carries on going to machine 1, and Companion 5 doesn't skip it for a
 * blank option. Old "Connection: set settings" buttons move to the new fields.
 */
function upgradeToRebel(_context, props) {
	const result = { updatedConfig: null, updatedSecrets: null, updatedActions: [], updatedFeedbacks: [] }
	if (props.config && moveConfigToMachine1(props.config)) result.updatedConfig = props.config
	const d = defaults()
	for (const action of props.actions ?? []) {
		let changed = false
		if (action.actionId === 'connectionSetSettings') {
			let anyGlobal = false
			let anyMachine = false
			for (const [from, to] of Object.entries(OldSetSettings)) {
				if (action.options[from] === undefined) continue
				action.options[to] = action.options[from]
				delete action.options[from]
				if (String(val(action.options[to]) ?? '').trim() !== '') {
					if (to.startsWith('m1_')) anyMachine = true
					else anyGlobal = true
				}
				changed = true
			}
			if (action.options.which === undefined) {
				action.options.which = wrap(anyMachine && !anyGlobal ? 'm1' : 'connection')
				changed = true
			}
			if (changed) result.updatedActions.push(action)
			continue
		}
		const own = d.actions[action.actionId]
		if (!own) continue
		const want = { ...own, target: 'legacy', delay: 'own' }
		for (const [k, v] of Object.entries(want)) {
			if (action.options[k] === undefined) {
				action.options[k] = wrap(v)
				changed = true
			}
		}
		if (changed) result.updatedActions.push(action)
	}
	for (const fb of props.feedbacks ?? []) {
		const own = d.feedbacks[fb.feedbackId]
		if (!own) continue
		let changed = false
		for (const [k, v] of Object.entries({ ...own, target: 'legacy' })) {
			if (fb.options[k] === undefined) {
				fb.options[k] = wrap(v)
				changed = true
			}
		}
		if (changed) result.updatedFeedbacks.push(fb)
	}
	return result
}

/**
 * OSCPoint Rebel 3.0.0-rebel.4: groups are gone. A Target of a group, or the old "All" choice, becomes
 * "All machines" (id 'default'); a Set connection settings button's Own feedback port moves to the one
 * Own ports and timeout switch. Expressions are left as written (they resolve "All" and machine names).
 */
function upgradeNoGroups(_context, props) {
	const result = { updatedConfig: null, updatedSecrets: null, updatedActions: [], updatedFeedbacks: [] }
	const fixTarget = (item) => {
		const t = item.options?.target
		if (!t || typeof t !== 'object' || t.isExpression) return false
		if (t.value === 'all' || /^g\d+$/.test(String(t.value))) {
			item.options.target = wrap('default')
			return true
		}
		return false
	}
	for (const action of props.actions ?? []) {
		let changed = fixTarget(action)
		if (action.actionId === 'connectionSetSettings') {
			for (const k of Object.keys(action.options)) {
				const m = /^m(\d+)_own_port$/.exec(k)
				if (!m) continue
				const own = `m${m[1]}_own`
				if (String(val(action.options[own]) ?? '').trim() === '') action.options[own] = action.options[k]
				delete action.options[k]
				changed = true
			}
		}
		if (changed) result.updatedActions.push(action)
	}
	for (const fb of props.feedbacks ?? []) if (fixTarget(fb)) result.updatedFeedbacks.push(fb)
	return result
}

module.exports = [upgradeToRebel, upgradeNoGroups]
module.exports.upgradeToRebel = upgradeToRebel
module.exports.upgradeNoGroups = upgradeNoGroups
