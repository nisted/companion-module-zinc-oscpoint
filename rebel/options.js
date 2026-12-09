// OSCPoint Rebel: option defaults (Companion 5 skips an action or feedback with any blank option,
// so presets and upgrades fill every one).

/** Every option's default */
function optionDefaults(options) {
	const out = {}
	for (const o of options ?? []) {
		if (o.type === 'static-text') continue
		let d = o.default
		if (d === undefined || d === null) {
			if (o.type === 'checkbox') d = false
			else if (o.type === 'number') d = o.min ?? 0
			else if (o.type === 'dropdown') d = o.choices?.[0]?.id ?? ''
			else if (o.type === 'colorpicker') d = 0
			else d = ''
		}
		out[o.id] = d
	}
	return out
}

module.exports = { optionDefaults }
