const { combineRgb } = require('@companion-module/base')

// Main / backup sync inside one connection (OSCPoint Rebel). Options left out here are filled
// with the action's or feedback's defaults when the presets are built (rebel/presets.js).
const white = combineRgb(255, 255, 255)

module.exports = {
	syncNow: {
		type: 'simple',
		name: 'Sync the default group to its top machine',
		style: { text: 'SYNC\nnow', size: '14', color: white, bgcolor: combineRgb(0, 102, 204) },
		steps: [{ down: [{ actionId: 'syncMachines', options: { target: 'default', source: 'top' } }], up: [] }],
		feedbacks: [{ feedbackId: 'syncOutOfStep', options: { machine: 'm2', source: 'm1' }, style: { bgcolor: combineRgb(200, 0, 0) } }],
	},
	syncStatus: {
		type: 'simple',
		name: 'ZOSCP1 vs ZOSCP2 (slide.build)',
		style: {
			text: '$(OSCPoint:zoscp1_name) $(OSCPoint:zoscp1_currentSlide).$(OSCPoint:zoscp1_buildPosition)\n$(OSCPoint:zoscp2_name) $(OSCPoint:zoscp2_currentSlide).$(OSCPoint:zoscp2_buildPosition)',
			size: '14',
			color: white,
			bgcolor: combineRgb(0, 120, 0),
		},
		steps: [],
		feedbacks: [{ feedbackId: 'syncOutOfStep', options: { machine: 'm2', source: 'm1' }, style: { bgcolor: combineRgb(200, 0, 0) } }],
	},
	openOnBackups: {
		type: 'simple',
		name: "Open the top machine's presentation on the others",
		style: { text: 'OPEN\n$(OSCPoint:presentationName)', size: '7', color: white, bgcolor: combineRgb(60, 60, 60) },
		steps: [{ down: [{ actionId: 'openFromMachine', options: { target: 'default', source: 'top' } }], up: [] }],
		feedbacks: [],
	},
	openAndSync: {
		type: 'simple',
		name: 'Open the presentation on the others, then sync',
		style: { text: 'OPEN +\nSYNC', size: '14', color: white, bgcolor: combineRgb(102, 0, 153) },
		steps: [
			{
				down: [
					{ actionId: 'openFromMachine', options: { target: 'default', source: 'top' } },
					{ actionId: 'syncMachines', options: { target: 'default', source: 'top' }, delay: 3000 },
				],
				up: [],
			},
		],
		feedbacks: [],
	},
}
