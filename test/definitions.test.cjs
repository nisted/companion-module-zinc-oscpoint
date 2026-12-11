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

test('Save works after an upgrade: every filled-in setting is saved back on start', async () => {
	const res = upgrades[0]({}, { config: { remotehost: '10.0.0.5', remoteport: 35551, localport: 35560, heartbeatTimeout: 10, helperPort: 0 }, actions: [], feedbacks: [] })
	const stored = res.updatedConfig
	const r = new Rebel({ label: 'OSCPoint' })
	await r.init({ ...stored })
	const saved = r.savedConfig
	assert.ok(saved, 'the filled-in config was saved back')
	assert.equal(saved.g1_name, 'Show')
	assert.equal(saved.g1_members, '1, 2')
	for (let slot = 1; slot <= 3; slot++) {
		assert.ok(saved[`m${slot}_name`], `machine ${slot} has a name`)
		assert.equal(saved[`m${slot}_delay`], '0', `machine ${slot} delay is filled`)
		assert.ok(saved[`m${slot}_net`], `machine ${slot} network is filled`)
	}
	assert.equal(saved.m1_net, 'full', 'the upgraded IP stays as typed')
	assert.equal(saved.m1_host, '10.0.0.5')
	// every dropdown on the page holds one of its choices (Companion greys out Save otherwise)
	for (const f of GetConfigFields(saved)) {
		if (f.type !== 'dropdown' || f.allowCustom) continue
		assert.ok(f.choices.some((c) => c.id === saved[f.id]), `${f.id} = ${saved[f.id]} is a choice`)
	}
	// saving from the page with gaps fills and saves again
	r.savedConfig = null
	const gappy = { ...saved }
	delete gappy.m2_delay
	await r.configUpdated(gappy)
	assert.equal(r.savedConfig?.m2_delay, '0')
	await r.destroy()
})

test('one PowerPoint machine: no Target, Delay or sync; the page hides multi-machine settings', async () => {
	const r = await rebel({ machine_count: 1, m1_host: '127.0.0.9' })
	for (const [id, d] of Object.entries(r.actions)) {
		assert.ok(!d.options.some((o) => o.id === 'target' || o.id === 'delay'), `action ${id} has no Target/Delay`)
	}
	for (const [id, d] of Object.entries(r.feedbacks)) {
		assert.ok(!d.options.some((o) => o.id === 'target'), `feedback ${id} has no Target`)
	}
	assert.equal(r.actions.syncMachines, undefined)
	assert.equal(r.actions.openFromMachine, undefined)
	assert.equal(r.feedbacks.syncOutOfStep, undefined)
	const ids = new Set([...Object.keys(r.actions), ...Object.keys(r.feedbacks)])
	const { structure, presets } = r.presets
	assert.ok(Object.keys(presets).length > 10, 'presets are there')
	for (const [pid, p] of Object.entries(presets)) {
		for (const step of p.steps ?? []) {
			for (const a of Object.values(step).filter(Array.isArray).flat()) {
				assert.ok(ids.has(a.actionId), `${pid} uses ${a.actionId}`)
				assert.ok(!('target' in a.options) && !('delay' in a.options), `${pid}: no Target/Delay`)
			}
		}
		for (const f of p.feedbacks ?? []) assert.ok(ids.has(f.feedbackId), `${pid} uses ${f.feedbackId}`)
	}
	const listed = new Set(structure.flatMap((s) => s.definitions.flatMap((d) => d.presets ?? [])))
	for (const id of listed) assert.ok(presets[id], `section lists ${id}, which exists`)
	const fields = GetConfigFields(r.config)
	const multi = fields.filter((f) => /machine_count\) > 1/.test(f.isVisibleExpression ?? '')).map((f) => f.id)
	for (const id of ['group_count', 'default_group', 'legacy_target', 'm1_delay', 'm1_own_port', 'm1_own']) assert.ok(multi.includes(id), `${id} hidden with one machine`)
	assert.ok(!multi.includes('m1_host') && !multi.includes('listen_port'))
	await r.destroy()
	// two machines: Target and Delay come back
	const r2 = await rebel({ machine_count: 2 })
	assert.ok(r2.actions.next.options.some((o) => o.id === 'target'))
	assert.ok(r2.actions.syncMachines)
	await r2.destroy()
})

test('IP fields: found on the network, network + last number, or the full IP', () => {
	const { machineHost, machineSettings, localNetworks } = require('../rebel/config.js')
	assert.equal(machineHost({ m1_net: '10.66.200.', m1_octet: '21' }, 1), '10.66.200.21')
	assert.equal(machineHost({ m1_net: '10.66.200.', m1_octet: '300' }, 1), '', 'last number over 255 is not used')
	assert.equal(machineHost({ m1_net: 'full', m1_host: ' 10.1.1.1 ' }, 1), '10.1.1.1')
	assert.equal(machineHost({ m1_found: '10.0.0.7:35553', m1_net: 'full', m1_host: '10.1.1.1' }, 1), '10.0.0.7', 'found wins')
	assert.equal(machineHost({ m1_found: '10.0.0.7:35553', m1_host: '10.9.9.9', m1_host_set: true }, 1), '10.9.9.9', 'an IP set by an action wins')
	assert.equal(machineSettings({ m2_net: '192.168.1.', m2_octet: '5' }, 2).remotehost, '192.168.1.5')
	assert.equal(machineHost({ m1_net: 'none', m1_host: '10.1.1.1' }, 1), '', 'nothing ticked: no IP')
	const { netKey } = require('../rebel/config.js')
	const config = validateConfig({ machine_count: 9, m1_net: '172.31.99.' })
	const fields = GetConfigFields(config)
	const ticks = fields.filter((f) => f.type === 'checkbox' && f.id.startsWith('m1_net_'))
	assert.ok(ticks.some((f) => f.id === 'm1_net_full'), 'Type the full IP is always there')
	assert.ok(ticks.some((f) => f.id === 'm1_net_172_31_99' && /not on this computer/.test(f.label)), 'a saved network not here is kept')
	assert.equal(config.m1_net_172_31_99, true, 'the saved network is ticked')
	for (const n of localNetworks()) assert.ok(ticks.some((f) => f.id === netKey(1, n.prefix)))
	assert.ok(!fields.some((f) => f.type === 'dropdown' && f.id === 'm1_net'), 'no network dropdown')
	// radio-like: each tickbox shows only while none of the others is ticked
	for (const f of ticks) for (const o of ticks) if (o !== f) assert.ok(f.isVisibleExpression.includes(`!$(options:${o.id})`), `${f.id} hides when ${o.id} is ticked`)
	// ticking one on the page picks it and clears the rest
	const picked = validateConfig({ ...config, m1_net_172_31_99: true, m1_net_full: true })
	assert.equal(picked.m1_net, 'full', 'the newly ticked one wins')
	assert.equal(picked.m1_net_172_31_99, false)
	const none = validateConfig({ ...picked, m1_net_full: false })
	assert.equal(none.m1_net, 'none')
	// an existing machine with an IP comes up as Type the full IP, ticked
	const old = validateConfig({ machine_count: 1, m1_host: '10.0.0.5' })
	assert.equal(old.m1_net_full, true)
	assert.equal(machineHost(old, 1), '10.0.0.5')
	assert.equal(fields.find((f) => f.id === 'm1_found').type, 'bonjour-device')
	assert.equal(fields.find((f) => f.id === 'm9_found'), undefined, 'the found list is on machines 1 to 8')
	const manifest = require('../companion/manifest.json')
	for (let n = 1; n <= 8; n++) assert.equal(manifest.bonjourQueries[`m${n}_found`].type, 'oscpoint-droid')
	assert.ok(fields.find((f) => f.id === 'local-ips'), "this computer's IPs are shown")
})

test('connection page: More info lines name real help sections (no links); the whole help is at the bottom', () => {
	const fs = require('node:fs')
	const { render, helpFile, outFile } = require('../tools/sync-help.cjs')
	const help = fs.readFileSync(helpFile, 'utf8')
	assert.equal(fs.readFileSync(outFile, 'utf8'), render(help), 'rebel/help-text.js matches HELP.md (run node tools/sync-help.cjs)')
	const headings = new Set(help.split('\n').filter((l) => /^#+ /.test(l)).map((l) => l.replace(/^#+ /, '')))
	const fields = GetConfigFields(validateConfig({ machine_count: 2 }))
	const infos = fields.filter((f) => f.id.endsWith('_info'))
	assert.ok(infos.length >= 4)
	for (const f of infos) {
		assert.ok(!/<a |href/.test(f.value), `${f.id} has no link`)
		const m = /see <b>(.+?)<\/b> in the help at the bottom of this page, or press <b>\?<\/b>/.exec(f.value)
		assert.ok(m && headings.has(m[1]), `${f.id} names a real section (${m?.[1]})`)
	}
	assert.equal(fields[fields.length - 1].id, 'help_all')
	assert.ok(fields[fields.length - 1].value.includes('OSCPoint Droid: the optional extra'))
	assert.ok(help.includes('https://github.com/nisted/oscpoint-droid/releases/latest'), 'help links straight to the Droid download')
	assert.ok(!/share an IP/.test(help + JSON.stringify(fields)), 'no shared-IP remark')
})

test('Droid buttons: red with the machines that have no Droid; presses skip them', async () => {
	const r = await rebel({ machine_count: 2, m1_host: '127.0.0.9', m2_host: '127.0.0.8', helper_port: 35553, heartbeat: 0 })
	try {
	assert.ok(r.feedbacks.droidMissing, 'Droid: not responding feedback')
	assert.ok(r.feedbacks.droidMissing.options.some((o) => o.id === 'target'))
	for (const v of ['droid_missing', 'all_droid_missing', 'g1_droid_missing', 'zoscp1_droid']) assert.ok(r.varDefs[v], `variable ${v}`)
	const { presets } = r.presets
	const droidIds = ['helperCustomShow', 'helperGotoBuild', 'helperNotesUp', 'helperNotesRotary', 'helperFontRotary', 'helperOverlayToggle', 'helperOverlaySetup']
	for (const id of droidIds) {
		const fb = presets[id].feedbacks.find((f) => f.feedbackId === 'droidMissing')
		assert.ok(fb, `${id} goes red without a Droid`)
		assert.equal(fb.style.bgcolor, 0xc80000)
		assert.match(fb.style.text, /No Droid:\n\$\(OSCPoint:droid_missing\)$/)
		assert.equal(fb.options.target, 'default')
	}
	assert.ok(!presets.helperStatus.feedbacks.some((f) => f.feedbackId === 'droidMissing'), 'the status button keeps its own look')
	// no Droid yet on either machine: both named, feedback on
	assert.deepEqual(r.droidMissing('default'), [1, 2])
	assert.equal(r.droidNames(r.droidMissing('default')), 'Main, Backup')
	assert.equal(r.feedbacks.droidMissing.callback({ options: { target: 'default' } }), true)
	// machine 1's Droid answers: only Backup is named
	r.machines.get(1).helperOnline = true
	r.droidChanged()
	assert.deepEqual(r.droidMissing('default'), [2])
	assert.equal(r.feedbacks.droidMissing.callback({ options: { target: 'm1' } }), false)
	// a press skips the machine without a Droid
	r.logs.length = 0
	r.sentOsc = []
	await r.runAction('helperOverlay', { options: { action: 'toggle', target: 'all', delay: '0' } }, {})
	assert.ok(r.logs.some(([l, m]) => l === 'info' && /ZOSCP2 Backup: .* skipped, its OSCPoint Droid isn't responding/.test(m)))
	assert.ok(!r.logs.some(([, m]) => /ZOSCP1 Main: .* skipped/.test(m)), 'machine 1 is not skipped')
	} finally {
		await r.destroy()
	}
	// one machine: no Target on the feedback, text says just No Droid
	const r1 = await rebel({ machine_count: 1, m1_host: '127.0.0.9', helper_port: 35553, heartbeat: 0 })
	try {
	assert.deepEqual(r1.feedbacks.droidMissing.options, [])
	const fb1 = r1.presets.presets.helperCustomShow.feedbacks.find((f) => f.feedbackId === 'droidMissing')
	assert.match(fb1.style.text, /No Droid$/)
	assert.equal(r1.feedbacks.droidMissing.callback({ options: {} }), true)
	} finally {
		await r1.destroy()
	}
})
