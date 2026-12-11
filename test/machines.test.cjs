const { test } = require('node:test')
const assert = require('node:assert/strict')
const Rebel = require('../main.js')
const { FakeOSCPoint, realOscSend } = require('./fake-oscpoint.cjs')

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
async function until(fn, ms = 4000) {
	const end = Date.now() + ms
	while (Date.now() < end) {
		if (fn()) return true
		await wait(20)
	}
	return false
}

let nextPort = 46000
function ports() {
	const base = nextPort
	nextPort += 10
	return { listen: base, remote: base + 1, helper: base + 3 }
}

async function rig(extra = {}, opts = {}) {
	const p = ports()
	const pp1 = new FakeOSCPoint({ ip: '127.0.0.2', port: p.remote, feedbackPort: p.listen })
	const pp2 = new FakeOSCPoint({ ip: '127.0.0.3', port: p.remote, feedbackPort: p.listen, ...opts.pp2 })
	await pp1.listen()
	await pp2.listen()
	const r = new Rebel({ label: 'OSCPoint', oscSend: realOscSend() })
	await r.init({
		machine_count: 3,
		listen_port: p.listen,
		remote_port: p.remote,
		helper_port: 0,
		heartbeat: 2,
		m1_host: '127.0.0.2',
		m2_host: '127.0.0.3',
		m2_delay: '150',
		...extra,
	})
	return { r, pp1, pp2, p }
}

async function done({ r, pp1, pp2 }) {
	await r.destroy()
	await pp1.close()
	await pp2.close()
}

test('two machines on one shared feedback port: told apart by IP, status and variables', async () => {
	const t = await rig()
	try {
		const { r } = t
		t.pp2.slide = 4
		assert.ok(await until(() => r.isConnected(1) && r.isConnected(2)), 'both machines reply')
		assert.ok(await until(() => r.vars.zoscp2_currentSlide === 4 && r.vars.zoscp1_currentSlide === 1), 'per-machine variables')
		assert.equal(r.status.s, 'ok')
		assert.match(r.status.m, /All 2 machines connected/)
		assert.equal(r.vars.zoscp1_name, 'Main')
		assert.equal(r.vars.zoscp2_name, 'Backup')
		assert.equal(r.vars.zoscp1_status, 'Top of All, Show')
		assert.equal(r.vars.zoscp2_status, 'Connected')
		assert.equal(r.vars.zoscp3_status, 'Not set up')
		assert.equal(r.vars.follow, 'ZOSCP1')
		assert.equal(r.vars.currentSlide, 1, 'main variables follow machine 1')
		assert.ok(r.varDefs.zoscp2_currentSlide && r.varDefs.currentSlide && r.varDefs.g1_top)
	} finally {
		await done(t)
	}
})

test('an action to the default group fires the top machine now and the backup after its delay', async () => {
	const t = await rig()
	try {
		const { r, pp1, pp2 } = t
		assert.ok(await until(() => r.isConnected(1) && r.isConnected(2)))
		const t0 = Date.now()
		await r.actions.next.callback({ options: { target: 'default', delay: 'own' } }, {})
		assert.ok(await until(() => pp1.got('/oscpoint/next').length === 1, 500), 'main gets it')
		assert.equal(pp2.got('/oscpoint/next').length, 0, 'backup waits for its delay')
		assert.ok(await until(() => pp2.got('/oscpoint/next').length === 1, 1000), 'backup gets it')
		assert.ok(Date.now() - t0 >= 140)
		// delay override and a single machine
		await r.actions.next.callback({ options: { target: 'm2', delay: '0' } }, {})
		assert.ok(await until(() => pp2.got('/oscpoint/next').length === 2, 300))
		assert.equal(pp1.got('/oscpoint/next').length, 1)
		// typed target: a machine's own name
		await r.actions.previous.callback({ options: { target: 'Backup', delay: 'own' } }, {})
		assert.ok(await until(() => pp2.got('/oscpoint/previous').length === 1, 300))
		// older buttons (no Target) go to machine 1
		await r.actions.next.callback({ options: {} }, {})
		assert.ok(await until(() => pp1.got('/oscpoint/next').length === 2, 300))
		assert.equal(pp2.got('/oscpoint/next').length, 2)
	} finally {
		await done(t)
	}
})

test('step-up: when the top machine goes quiet the backup takes over with no delay', async () => {
	const t = await rig()
	try {
		const { r, pp1, pp2 } = t
		assert.ok(await until(() => r.isConnected(1) && r.isConnected(2)))
		pp1.silent = true
		assert.ok(await until(() => !r.isConnected(1), 6000), 'main shows offline after the timeout')
		assert.ok(await until(() => r.vars.follow === 'ZOSCP2'), 'main variables follow the backup')
		assert.equal(r.vars.zoscp2_status, 'Top of All, Show')
		assert.equal(r.status.s, 'unknown_warning')
		await r.actions.next.callback({ options: { target: 'default', delay: 'own' } }, {})
		assert.ok(await until(() => pp2.got('/oscpoint/next').length === 1, 100), 'backup fires straight away')
	} finally {
		await done(t)
	}
})

test('sync: brings the backup to the main machine slide and build; any machine can be the source', async () => {
	const t = await rig()
	try {
		const { r, pp1, pp2 } = t
		pp1.slide = 5
		pp1.build = 2
		assert.ok(await until(() => r.isConnected(1) && r.isConnected(2) && r.vars.zoscp1_currentSlide === 5))
		assert.equal(await r.feedbacks.syncOutOfStep.callback({ options: { machine: 'm2', source: 'm1' } }), true)
		await r.actions.syncMachines.callback({ options: { target: 'default', source: 'top', mirrorStartStop: true, useHelper: false, stepDelay: 0, startDelay: 0 } })
		assert.ok(await until(() => pp2.slide === 5 && pp2.build === 2), 'backup at 5.2')
		assert.ok(await until(() => r.vars.zoscp2_currentSlide === 5 && r.vars.zoscp2_buildPosition === 2))
		assert.equal(await r.feedbacks.syncOutOfStep.callback({ options: { machine: 'm2', source: 'm1' } }), false)
		// the other way round: main follows the backup
		pp2.slide = 7
		pp2.build = 0
		pp2.position()
		assert.ok(await until(() => r.vars.zoscp2_currentSlide === 7))
		await r.actions.syncMachines.callback({ options: { target: 'all', source: 'ZOSCP2', mirrorStartStop: true, stepDelay: 0, startDelay: 0 } })
		assert.ok(await until(() => pp1.slide === 7 && pp1.build === 0), 'main follows the backup when picked')
	} finally {
		await done(t)
	}
})

test('own feedback port for a machine', async () => {
	const p = ports()
	const own = p.listen + 5
	const pp1 = new FakeOSCPoint({ ip: '127.0.0.2', port: p.remote, feedbackPort: p.listen })
	const pp2 = new FakeOSCPoint({ ip: '127.0.0.2', port: p.remote + 1, feedbackPort: own })
	await pp1.listen()
	await pp2.listen()
	const r = new Rebel({ label: 'OSCPoint', oscSend: realOscSend() })
	try {
		await r.init({
			listen_port: p.listen,
			remote_port: p.remote,
			helper_port: 0,
			heartbeat: 2,
			m1_host: '127.0.0.2',
			m2_host: '127.0.0.2',
			m2_own: true,
			m2_remote_port: p.remote + 1,
			m2_helper_port: 0,
			m2_heartbeat: 2,
			m2_own_port: true,
			m2_listen_port: own,
		})
		pp2.slide = 9
		assert.ok(await until(() => r.isConnected(1) && r.isConnected(2)), 'same IP, told apart by port')
		assert.ok(await until(() => r.vars.zoscp2_currentSlide === 9 && r.vars.zoscp1_currentSlide === 1))
	} finally {
		await r.destroy()
		await pp1.close()
		await pp2.close()
	}
})

test('Set connection settings: per machine, rejects bad values, Change back restores', async () => {
	const t = await rig()
	try {
		const { r } = t
		const act = r.actions.connectionSetSettings
		await act.callback({ options: { which: 'm2', m2_name: 'Spare', m2_delay: '-5' } })
		assert.equal(r.config.m2_name, 'Spare')
		assert.equal(r.config.m2_delay, '150', 'negative delay rejected')
		assert.ok(r.logs.some(([l, m]) => l === 'warn' && /Delay time/.test(m)))
		await act.callback({ options: { which: 'connection', remote_port: '99999', heartbeat: '5' } })
		assert.equal(r.config.heartbeat, 5)
		assert.notEqual(r.config.remote_port, 99999)
		// fields of another machine are ignored when not shown
		await act.callback({ options: { which: 'connection', m1_name: 'Nope' } })
		assert.equal(r.config.m1_name, 'Main')
		// the connection page keeps the action's value until Change back
		const page = { ...r.config, m2_name: 'Typed' }
		await r.configUpdated(page)
		assert.equal(r.config.m2_name, 'Spare')
		await r.configUpdated({ ...r.config, m2_name_back: true })
		assert.equal(r.config.m2_name, 'Backup', 'Change back restores the value from before the action')
		assert.equal(r.config.m2_name_set, false)
	} finally {
		await done(t)
	}
})

test('Helper actions go to each Target machine on its own Helper port; feedbacks follow their Target', async () => {
	const t = await rig({ helper_port: 0 })
	try {
		const { r, p } = t
		// machine 2 has its own remote port: give it the real one, and a Helper port
		await r.configUpdated({ ...r.config, m2_own: true, m2_remote_port: p.remote, m2_helper_port: p.helper, m2_heartbeat: 2 })
		assert.ok(await until(() => r.isConnected(1) && r.isConnected(2)))
		// pretend machine 2's Droid has answered its ping
		const m2 = r.machines.get(2)
		m2.listener.helperLastSeen = Date.now()
		m2.helperOnline = true
		r.sentOsc.length = 0
		await r.actions.helperGotoBuild.callback({ options: { slide: '3', build: '2', target: 'all', delay: '0' } }, {})
		const helper = r.sentOsc.filter((s) => s.path === '/oscpoint/helper/goto/slidebuild')
		assert.equal(helper.length, 1, 'machine 1 has the Helper off, so only machine 2 gets it')
		assert.equal(helper[0].host, '127.0.0.3')
		assert.equal(helper[0].port, p.helper)
		assert.ok(r.logs.some(([l, m]) => l === 'info' && /ZOSCP1 Main: .* skipped, its OSCPoint Droid/.test(m)), 'machine 1 logs why')
		// a feedback follows its Target
		t.pp2.state = 'edit'
		t.pp2.feedback()
		assert.ok(await until(() => r.vars.zoscp2_state === 'edit' && r.vars.zoscp1_state === 'running'))
		assert.equal(await r.feedbacks.showState.callback({ options: { state: 'edit', target: 'm2' } }, {}), true)
		assert.equal(await r.feedbacks.showState.callback({ options: { state: 'edit', target: 'default' } }, {}), false)
		assert.equal(await r.feedbacks.machineStatus.callback({ options: { machine: 'm2', state: 'top', group: 'default' } }), false)
		assert.equal(await r.feedbacks.machineStatus.callback({ options: { machine: 'm1', state: 'top', group: 'g1' } }), true)
	} finally {
		await done(t)
	}
})
