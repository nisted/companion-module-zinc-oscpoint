// OSCPoint Rebel: presets. The original ones, the machine presets, and every action and feedback
// in them given all its options (Companion 5 skips any with a blank option).
const { combineRgb } = require('@companion-module/base')
const originalPresets = require('../presets')
const { fixedName, machineLabel, range, machineCount } = require('./config')
const { optionDefaults } = require('./options')

function machinePresets(config) {
	const presets = {}
	const ids = []
	for (const slot of range(machineCount(config))) {
		const p = fixedName(slot).toLowerCase()
		const id = `machine_status_${slot}`
		ids.push(id)
		presets[id] = {
			type: 'simple',
			name: `${machineLabel(config, slot)}: status`,
			style: {
				text: `$(OSCPoint:${p}_name)\n$(OSCPoint:${p}_status)`,
				size: '14',
				color: combineRgb(255, 255, 255),
				bgcolor: combineRgb(150, 0, 0),
			},
			steps: [],
			feedbacks: [
				{ feedbackId: 'machineStatus', options: { machine: `m${slot}`, state: 'connected' }, style: { bgcolor: combineRgb(0, 102, 0) } },
				{
					feedbackId: 'machineStatus',
					options: { machine: `m${slot}`, state: 'top', group: 'default' },
					style: { bgcolor: combineRgb(0, 150, 0) },
				},
			],
		}
		const pos = `machine_position_${slot}`
		ids.push(pos)
		presets[pos] = {
			type: 'simple',
			name: `${machineLabel(config, slot)}: slide and build`,
			style: {
				text: `$(OSCPoint:${p}_name)\n$(OSCPoint:${p}_currentSlide).$(OSCPoint:${p}_buildPosition)`,
				size: '14',
				color: combineRgb(255, 255, 255),
				bgcolor: combineRgb(0, 0, 0),
			},
			steps: [],
			feedbacks: [],
		}
	}
	const follow = 'machine_follow'
	ids.unshift(follow)
	presets[follow] = {
		type: 'simple',
		name: 'Machine the main variables follow',
		style: { text: 'Following\n$(OSCPoint:follow_name)', size: '14', color: combineRgb(255, 255, 255), bgcolor: combineRgb(0, 0, 102) },
		steps: [],
		feedbacks: [],
	}
	return { presets, ids }
}

/** Give one action/feedback entry every option, keeping what the preset set */
function fill(entry, defs, idKey) {
	const def = defs[entry[idKey]]
	if (!def) return entry
	// every option the definition has, and only those (one machine has no Target or Delay)
	const options = optionDefaults(def.options)
	for (const [k, v] of Object.entries(entry.options ?? {})) if (k in options) options[k] = v
	return { ...entry, options }
}

function fillPreset(preset, actions, feedbacks) {
	const out = { ...preset }
	out.steps = (preset.steps ?? []).map((step) => {
		const s = { ...step }
		for (const [k, v] of Object.entries(step)) {
			if (Array.isArray(v)) s[k] = v.map((a) => fill(a, actions, 'actionId'))
			else if (v && typeof v === 'object' && Array.isArray(v.actions)) s[k] = { ...v, actions: v.actions.map((a) => fill(a, actions, 'actionId')) }
		}
		return s
	})
	out.feedbacks = (preset.feedbacks ?? []).map((f) => fill(f, feedbacks, 'feedbackId'))
	return out
}

/** Actions that only work through OSCPoint Droid */
const DroidActionIds = new Set(['helperCustomShowStart', 'helperCustomShowRefresh', 'helperGotoBuild', 'helperNotesScroll', 'helperNotesFont', 'helperOverlay'])

/** Every Droid button goes red and says which machines have no Droid responding */
function addDroidLooks(presets, single) {
	for (const [id, preset] of Object.entries(presets)) {
		const ids = (preset.steps ?? []).flatMap((step) => Object.values(step).flatMap((v) => (Array.isArray(v) ? v : Array.isArray(v?.actions) ? v.actions : [])))
		if (!ids.some((a) => DroidActionIds.has(a.actionId))) continue
		const label = String(preset.style?.text ?? preset.name).replace(/\n/g, ' ')
		// a new object: the original presets are shared between connections
		presets[id] = {
			...preset,
			feedbacks: [
			...(preset.feedbacks ?? []),
			{
				feedbackId: 'droidMissing',
				options: {},
				style: {
					bgcolor: combineRgb(200, 0, 0),
					color: combineRgb(255, 255, 255),
					size: 'auto',
					text: single ? `${label}\nNo Droid` : `${label}\nNo Droid:\n$(OSCPoint:droid_missing)`,
				},
			},
			],
		}
	}
}

function usesMissing(preset, actions, feedbacks) {
	for (const step of preset.steps ?? []) {
		for (const v of Object.values(step)) {
			const list = Array.isArray(v) ? v : Array.isArray(v?.actions) ? v.actions : []
			if (list.some((a) => !actions[a.actionId])) return true
		}
	}
	return (preset.feedbacks ?? []).some((f) => !feedbacks[f.feedbackId])
}

/**
 * @param {object} self - the Rebel connection
 * @param {object} actions - the action definitions given to Companion
 * @param {object} feedbacks - the feedback definitions given to Companion
 */
function buildPresets(self, actions, feedbacks) {
	const { structure, presets } = originalPresets()
	const m = machinePresets(self.config)
	Object.assign(presets, m.presets)
	structure.splice(1, 0, {
		id: 'machines_section',
		name: 'Machines',
		definitions: [
			{
				id: 'machines_group',
				type: 'simple',
				name: 'Status of each PowerPoint machine',
				description:
					'Green when connected, brighter green when it is the top machine of the default group, red when offline or not set up.',
				presets: m.ids,
			},
		],
	})
	addDroidLooks(presets, machineCount(self.config) === 1)
	const filled = {}
	for (const [id, p] of Object.entries(presets)) {
		// leave out presets using actions or feedbacks this connection doesn't have (sync, with one machine)
		if (usesMissing(p, actions, feedbacks)) continue
		filled[id] = fillPreset(p, actions, feedbacks)
	}
	// only list presets that exist (keeps the structure and the presets in step)
	for (const section of structure) {
		for (const d of section.definitions ?? []) if (Array.isArray(d.presets)) d.presets = d.presets.filter((id) => filled[id])
		section.definitions = (section.definitions ?? []).filter((d) => !Array.isArray(d.presets) || d.presets.length > 0)
	}
	return { structure: structure.filter((section) => section.definitions.length > 0), presets: filled }
}

module.exports = { buildPresets }
