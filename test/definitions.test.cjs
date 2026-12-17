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
	const config = validateConfig({ machine_count: 5, group_count: 2, droid_settings: true })
	const fields = GetConfigFields(config)
	for (const f of fields) {
		if (f.type === 'static-text') continue
		if (f.id.endsWith('_set')) continue
		assert.ok(f.tooltip && f.tooltip.length > 10, `config field ${f.id} has a tooltip`)
	}
	const ids = fields.map((f) => f.id)
	assert.equal(new Set(ids).size, ids.length, 'config ids are unique')
	assert.ok(ids.includes('m5_host') && ids.includes('m5_found') && ids.includes('crew'))
	assert.ok(!ids.some((id) => /^g\d+_|default_group|group_count|_info$|_own_port$/.test(id)), 'no groups, More info lines or Own feedback port switch')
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
	assert.equal(saved.group_count, 0)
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
	for (const id of ['legacy_target', 'm1_delay', 'm1_own', 'm1_listen_port', 'ports_head']) assert.ok(multi.includes(id), `${id} hidden with one machine`)
	assert.ok(!multi.includes('m1_host') && !multi.includes('listen_port'))
	await r.destroy()
	// two machines: Target and Delay come back
	const r2 = await rebel({ machine_count: 2 })
	assert.ok(r2.actions.next.options.some((o) => o.id === 'target'))
	assert.ok(r2.actions.syncMachines)
	await r2.destroy()
})

test('IP fields: network + last number, or IP or host name; found on the network with Rebel Droid settings on', () => {
	const { machineHost, machineSettings, localNetworks } = require('../rebel/config.js')
	assert.equal(machineHost({ m1_net: '10.66.200.', m1_octet: '21' }, 1), '10.66.200.21')
	assert.equal(machineHost({ m1_net: '10.66.200.', m1_octet: '300' }, 1), '', 'last number over 255 is not used')
	assert.equal(machineHost({ m1_net: 'full', m1_host: ' H04-GFXA ' }, 1), 'H04-GFXA', 'a host name')
	assert.equal(machineHost({ droid_settings: true, m1_found: '10.0.0.7:35553', m1_net: 'full', m1_host: '10.1.1.1' }, 1), '10.0.0.7', 'found wins')
	assert.equal(machineHost({ droid_settings: false, m1_found: '10.0.0.7:35553', m1_net: 'full', m1_host: '10.1.1.1' }, 1), '10.1.1.1', 'found ignored with Rebel Droid settings off')
	assert.equal(machineHost({ droid_settings: true, m1_found: '10.0.0.7:35553', m1_host: '10.9.9.9', m1_host_set: true }, 1), '10.9.9.9', 'an IP set by an action wins')
	assert.equal(machineSettings({ m2_net: '192.168.1.', m2_octet: '5' }, 2).remotehost, '192.168.1.5')
	const config = validateConfig({ machine_count: 9, m1_net: '172.31.99.' })
	const fields = GetConfigFields(config)
	const net = fields.find((f) => f.id === 'm1_net')
	assert.equal(net.type, 'dropdown', 'one dropdown that always lists every network')
	assert.equal(net.choices[net.choices.length - 1].id, 'full')
	assert.equal(net.choices[net.choices.length - 1].label, 'Enter IP or host name')
	assert.ok(net.choices.some((c) => c.id === '172.31.99.' && /not on this computer/.test(c.label)), 'a saved network not here is kept')
	for (const n of localNetworks()) assert.ok(net.choices.some((c) => c.id === n.prefix))
	assert.equal(fields.find((f) => f.id === 'm1_host').label, 'IP or host name')
	// rebel.3 tickboxes are tidied away; nothing ticked becomes Enter IP or host name, blank
	const from3 = validateConfig({ machine_count: 2, m1_net: '10.66.100.', m1_net_10_66_100: true, m1_net_full: false, m2_net: 'none', m2_host: 'old' })
	assert.ok(!Object.keys(from3).some((k) => /^m\d+_net_/.test(k)))
	assert.equal(from3.m1_net, '10.66.100.')
	assert.equal(from3.m2_net, 'full')
	assert.equal(from3.m2_host, '')
	// found lists: under More settings, shown with Rebel Droid settings on, machines 1 to 8 only
	const found = fields.find((f) => f.id === 'm1_found')
	assert.equal(found.type, 'bonjour-device')
	assert.equal(found.isVisibleExpression, '$(options:droid_settings)')
	assert.ok(fields.indexOf(found) > fields.findIndex((f) => f.id === 'droid_settings'))
	assert.equal(fields.find((f) => f.id === 'm9_found'), undefined)
	assert.equal(validateConfig({ machine_count: 1, m1_found: '10.0.0.7:35553' }).droid_settings, true, 'a found machine in use keeps the switch on')
	const manifest = require('../companion/manifest.json')
	for (let n = 1; n <= 8; n++) assert.equal(manifest.bonjourQueries[`m${n}_found`].type, 'oscpoint-droid')
	assert.ok(fields.find((f) => f.id === 'local-ips'), "this computer's IPs are shown")
})

test('ports: default section below the last machine; one Own ports and timeout switch per machine', () => {
	const { machineSettings } = require('../rebel/config.js')
	const config = validateConfig({ machine_count: 3, m1_host: 'a', m2_host: 'b', m3_host: 'c' })
	const fields = GetConfigFields(config)
	const idx = (id) => fields.findIndex((f) => f.id === id)
	assert.ok(idx('ports_head') > idx('m3_heartbeat') && idx('listen_port') > idx('ports_head'), 'defaults come after the last machine')
	assert.equal(config.m2_listen_port, 35552)
	assert.equal(config.m3_listen_port, 35554)
	assert.equal(machineSettings(config, 2).localport, 35550, 'switch off: the default feedback port')
	config.m2_own = true
	assert.equal(machineSettings(config, 2).localport, 35552, 'switch on: its own')
	assert.equal(machineSettings({ ...config, machine_count: 1, m1_own: true, m1_listen_port: 40000 }, 1).localport, 35550, 'one machine always uses the defaults')
	// the old two switches become one, keeping the ports each machine used
	const old = validateConfig({ machine_count: 3, listen_port: 35550, remote_port: 35551, helper_port: 35553, heartbeat: 10,
		m1_own_port: true, m1_listen_port: 35560, m1_own: false, m1_remote_port: 1, m1_helper_port: 2, m1_heartbeat: 3,
		m2_own_port: false, m2_listen_port: 1, m2_own: true, m2_remote_port: 36000, m2_helper_port: 36001, m2_heartbeat: 4 })
	assert.deepEqual([old.m1_own, old.m1_listen_port, old.m1_remote_port, old.m1_helper_port, old.m1_heartbeat], [true, 35560, 35551, 35553, 10])
	assert.deepEqual([old.m2_own, old.m2_listen_port, old.m2_remote_port, old.m2_helper_port, old.m2_heartbeat], [true, 35550, 36000, 36001, 4])
	assert.equal(old.m3_own, false)
	assert.equal(old.m1_own_port, undefined)
	// headings: just the machine's name, no fixed name, and long enough that Companion gives them the full width
	const head = fields.find((f) => f.id === 'm2_head')
	assert.ok(head.value.includes('Backup') && !/ZOSCP/i.test(head.value) && head.value.includes('\n'))
	assert.ok(!fields.some((f) => f.type === 'static-text' && f.id !== 'help_all' && /zoscp\d_/i.test(String(f.value))), 'no variables line in the page body')
})

test('connection page: the whole help at the bottom under a big Help heading', () => {
	const fs = require('node:fs')
	const { render, helpFile, outFile } = require('../tools/sync-help.cjs')
	const help = fs.readFileSync(helpFile, 'utf8')
	assert.equal(fs.readFileSync(outFile, 'utf8'), render(help), 'rebel/help-text.js matches HELP.md (run node tools/sync-help.cjs)')
	const fields = GetConfigFields(validateConfig({ machine_count: 2 }))
	const last = fields[fields.length - 1]
	assert.equal(last.id, 'help_all')
	assert.match(last.value, /<h1[^>]*>Help<\/h1>/)
	assert.ok(last.value.includes('OSCPoint Droid: the optional extra'))
	assert.ok(help.includes('https://github.com/nisted/oscpoint-droid/releases/latest'), 'help links straight to the Droid download')
	assert.ok(!/share an IP/.test(help + JSON.stringify(fields)), 'no shared-IP remark')
	assert.ok(!/\bslot\b|default group|tick/i.test(help), 'no slots, groups or tickboxes in the help')
})

test('Droid buttons: red with the machines that have no Droid; presses skip them', async () => {
	const r = await rebel({ machine_count: 2, m1_host: '127.0.0.9', m2_host: '127.0.0.8', helper_port: 35553, heartbeat: 0 })
	try {
	assert.ok(r.feedbacks.droidMissing, 'Droid: not responding feedback')
	assert.ok(r.feedbacks.droidMissing.options.some((o) => o.id === 'target'))
	for (const v of ['droid_missing', 'all_droid_missing', 'zoscp1_droid']) assert.ok(r.varDefs[v], `variable ${v}`)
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

test('upgrade from rebel.2/3: group and All targets become All machines; Own feedback port moves to Own ports and timeout', () => {
	const { upgradeNoGroups } = require('../upgrades.js')
	const w = (v) => ({ value: v, isExpression: false })
	const res = upgradeNoGroups({}, {
		config: null,
		actions: [
			{ actionId: 'next', options: { target: w('g1') } },
			{ actionId: 'next', options: { target: w('all') } },
			{ actionId: 'next', options: { target: w('m2') } },
			{ actionId: 'next', options: { target: { value: '"Show"', isExpression: true } } },
			{ actionId: 'connectionSetSettings', options: { which: w('m2'), m2_own_port: w('on'), m2_own: w('') } },
		],
		feedbacks: [{ feedbackId: 'showState', options: { target: w('g2') } }],
	})
	assert.equal(res.updatedActions.length, 3)
	assert.deepEqual(res.updatedActions.slice(0, 2).map((a) => a.options.target.value), ['default', 'default'])
	assert.equal(res.updatedActions[2].options.m2_own.value, 'on')
	assert.equal(res.updatedActions[2].options.m2_own_port, undefined)
	assert.equal(res.updatedFeedbacks[0].options.target.value, 'default')
})
