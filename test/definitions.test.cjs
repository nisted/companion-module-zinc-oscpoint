// Companion 5 rules, the Rebel tooltip rule, and the upgrade from the single-machine module
const { test } = require('node:test')
const assert = require('node:assert/strict')
const Rebel = require('../main.js')
const upgrades = require('../upgrades.js')
const { GetConfigFields, validateConfig } = require('../rebel/config.js')

async function rebel(config = {}) {
	const r = new Rebel({ label: 'OSCPoint' })
	await r.init({ helper_port: 0, ...config })
	return r
}

test('every action and feedback option has a tooltip; dropdown defaults are real choices', async () => {
	const r = await rebel({ m1_host: '127.0.0.9' })
	for (const [kind, defs] of [
		['action', r.actions],
		['feedback', r.feedbacks],
	]) {
		for (const [id, d] of Object.entries(defs)) {
			for (const o of d.options) {
				if (o.type === 'static-text') continue
				assert.ok(o.tooltip && o.tooltip.length > 10, `${kind} ${id} option ${o.id} has a tooltip`)
				if (o.type === 'dropdown' && !o.allowCustom) {
					assert.ok(o.choices.some((c) => c.id === o.default), `${kind} ${id} ${o.id}: default ${o.default} is a choice`)
				}
				assert.notEqual(o.default, undefined, `${kind} ${id} ${o.id} has a default`)
				assert.equal(typeof o.isVisible, 'undefined', `${kind} ${id} ${o.id}: no isVisible function in base 2.x`)
				assert.notEqual(typeof o.isVisibleExpression, 'function', `${kind} ${id} ${o.id}: isVisibleExpression is text`)
			}
			if (d.type === 'advanced') assert.ok(Array.isArray(d.affectedProperties), `feedback ${id} declares affectedProperties`)
		}
	}
	await r.destroy()
})

test('fields read by isVisibleExpression cannot be expressions', async () => {
	const r = await rebel()
	for (const defs of [r.actions, r.feedbacks]) {
		for (const [id, d] of Object.entries(defs)) {
			for (const o of d.options) {
				if (!o.isVisibleExpression) continue
				for (const m of o.isVisibleExpression.matchAll(/\$\(options:(\w+)\)/g)) {
					const read = d.options.find((x) => x.id === m[1])
					assert.ok(read, `${id}: ${o.id} reads ${m[1]}, which exists`)
					assert.equal(read.disableAutoExpression, true, `${id}: ${m[1]} has disableAutoExpression`)
				}
			}
		}
	}
	await r.destroy()
})

test('every preset carries every option, with a real choice for dropdowns', async () => {
	const r = await rebel()
	const { structure, presets } = r.presets
	const listed = new Set(structure.flatMap((s) => s.definitions.flatMap((d) => d.presets)))
	for (const id of Object.keys(presets)) assert.ok(listed.has(id), `preset ${id} is in a section`)
	for (const id of listed) assert.ok(presets[id], `section lists ${id}, which exists`)
	for (const [pid, p] of Object.entries(presets)) {
		for (const step of p.steps) {
			const lists = Object.values(step).filter(Array.isArray)
			for (const a of lists.flat()) {
				const def = r.actions[a.actionId]
				assert.ok(def, `${pid}: action ${a.actionId} exists`)
				for (const o of def.options) {
					if (o.type === 'static-text') continue
					assert.ok(o.id in a.options, `${pid}: ${a.actionId} has ${o.id}`)
					assert.notEqual(a.options[o.id], undefined, `${pid}: ${a.actionId}.${o.id} is filled`)
					if (o.type === 'dropdown' && !o.allowCustom)
						assert.ok(o.choices.some((c) => c.id === a.options[o.id]), `${pid}: ${a.actionId}.${o.id}=${a.options[o.id]} is a choice`)
				}
			}
		}
		for (const f of p.feedbacks) {
			const def = r.feedbacks[f.feedbackId]
			assert.ok(def, `${pid}: feedback ${f.feedbackId} exists`)
			for (const o of def.options) {
				if (o.type === 'static-text') continue
				assert.ok(o.id in f.options, `${pid}: ${f.feedbackId} has ${o.id}`)
				if (o.type === 'dropdown' && !o.allowCustom)
					assert.ok(o.choices.some((c) => c.id === f.options[o.id]), `${pid}: ${f.feedbackId}.${o.id}=${f.options[o.id]} is a choice`)
			}
		}
	}
	assert.ok(presets.machine_status_1 && presets.machine_status_3 && presets.syncNow)
	await r.destroy()
})

test('every connection field has a tooltip; ids are unique', () => {
	const config = validateConfig({ machine_count: 5, group_count: 2 })
	const fields = GetConfigFields(config)
	for (const f of fields) {
		if (f.type === 'static-text') continue
		if (f.id.endsWith('_set')) continue
		assert.ok(f.tooltip && f.tooltip.length > 10, `config field ${f.id} has a tooltip`)
	}
	const ids = fields.map((f) => f.id)
	assert.equal(new Set(ids).size, ids.length, 'config ids are unique')
	assert.ok(ids.includes('m5_host') && ids.includes('g2_members') && ids.includes('crew'))
})

test('variables are defined as an object, with per-machine copies', async () => {
	const r = await rebel()
	assert.ok(!Array.isArray(r.varDefs))
	assert.ok(r.varDefs.currentSlide && r.varDefs.zoscp1_currentSlide && r.varDefs.zoscp3_status && r.varDefs.follow)
	await r.destroy()
})

test('upgrade: the single-machine connection becomes ZOSCP1; old buttons keep going to it', () => {
	const config = {
		remotehost: '10.0.0.5',
		remoteport: 35551,
		localport: 35560,
		heartbeatTimeout: 10,
		helperPort: 35553,
		allowSet_remotehost: true,
		settingSnapshots: { remotehost: '10.0.0.1' },
	}
	const actions = [
		{ id: 'a1', controlId: 'c', actionId: 'next', options: {} },
		{ id: 'a2', controlId: 'c', actionId: 'goto_slide_number', options: { slideNumber: { value: 4, isExpression: false } } },
		{ id: 'a3', controlId: 'c', actionId: 'connectionSetSettings', options: { remotehost: { value: '$(custom:ip)', isExpression: false } } },
	]
	const feedbacks = [{ id: 'f1', controlId: 'c', feedbackId: 'showState', options: { state: { value: 'running', isExpression: false } } }]
	const res = upgrades[0]({}, { config, actions, feedbacks })
	const c = res.updatedConfig
	assert.equal(c.m1_host, '10.0.0.5')
	assert.equal(c.listen_port, 35560)
	assert.equal(c.machine_count, 3)
	assert.equal(c.legacy_target, 'm1')
	assert.equal(c.m1_host_set, true, 'old tick becomes set by an action')
	assert.deepEqual(JSON.parse(c.action_saved), { m1_host: '10.0.0.1' }, 'Change back returns to the old snapshot')
	assert.equal(c.remotehost, undefined)
	assert.deepEqual(actions[0].options.target, { value: 'legacy', isExpression: false })
	assert.deepEqual(actions[0].options.delay, { value: 'own', isExpression: false })
	assert.equal(actions[1].options.slideNumber.value, 4, 'existing values kept')
	assert.equal(actions[2].options.m1_host.value, '$(custom:ip)')
	assert.equal(actions[2].options.which.value, 'm1')
	assert.equal(feedbacks[0].options.target.value, 'legacy')
	assert.equal(feedbacks[0].options.state.value, 'running')
	// running it again changes nothing
	const again = upgrades[0]({}, { config: c, actions: [], feedbacks: [] })
	assert.equal(again.updatedConfig, null)
})
