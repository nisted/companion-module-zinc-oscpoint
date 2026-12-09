const filePresets = require('./presets/files.js')
const mediaPresets = require('./presets/media.js')
const slidesPresets = require('./presets/slides.js')
const syncPresets = require('./presets/sync.js')
const helperPresets = require('./presets/helper.js')

// Builds the original presets (sections and buttons); rebel/presets.js adds the machine presets
// and fills in every option.
module.exports = function () {
	let presets = { ...filePresets, ...mediaPresets, ...slidesPresets, ...syncPresets, ...helperPresets }
	//let presets = { ...filePresets, ...mediaPresets }
	const structure = [{
		id: 'slides_section',
		name: 'Basics',
		// description: 'Slide show control and feedback',
		definitions: [
			{
				id: 'slides_control',
				type: 'simple',
				name: 'Slide control',
				text: '',
				presets: ['prev', 'next', 'prevSection', 'nextSection'],
			},
			{
				id: 'slideshow_control',
				type: 'simple',
				name: 'Slide show control',
				text: '',
				presets: ['startSlideshowFromStart', 'startSlideshowFromCurrent', 'stopSlideshow', 'pauseSlideshow', 'resumeSlideshow', 'white', 'black', 'laser', 'setWallpaper'],
			},
			{
				id: 'slides_feedback',
				type: 'simple',
				name: 'Slide show feedback',
				// description: 'Live slide show status reporting',
				presets: ['showState', 'presentationName', 'slideNumbers', 'buildNumbers', 'notes'],
			},
		],
	},
	{
		id: 'sync_section',
		name: 'Main / backup sync',
		definitions: [
			{
				id: 'sync_group',
				type: 'simple',
				name: 'Keep the machines in step',
				description:
					'Main and backup in one connection. "Sync" brings the default group\'s other machines to the top machine\'s slide and build. To keep them following, add a trigger on "variable changed" for $(OSCPoint:currentSlide), $(OSCPoint:buildPosition) and $(OSCPoint:state) with the action "Sync: bring machines into step".',
				presets: ['syncNow', 'syncStatus', 'openOnBackups', 'openAndSync'],
			},
		],
	},
	{
		id: 'helper_section',
		name: 'OSCPoint Helper',
		definitions: [
			{
				id: 'helper_shows',
				type: 'simple',
				name: 'Custom shows & builds',
				description: 'Needs the OSCPoint Helper app running on the PowerPoint machine. Pick the show in the button\'s action.',
				presets: ['helperStatus', 'helperCustomShow', 'helperCustomShowRefresh', 'helperGotoBuild'],
			},
			{
				id: 'helper_notes',
				type: 'simple',
				name: 'Presenter View notes',
				presets: ['helperNotesUp', 'helperNotesDown', 'helperNotesTop', 'helperNotesRotary', 'helperFontLarger', 'helperFontSmaller', 'helperFontRotary'],
			},
			{
				id: 'helper_overlay',
				type: 'simple',
				name: 'VT remaining-time overlay',
				presets: ['helperOverlayToggle', 'helperOverlayBigger', 'helperOverlaySmaller', 'helperOverlaySetup'],
			},
		],
	},
	{
		id: 'media_section',
		name: 'Media control',
		// optional description
		definitions: [
			{
				id: 'media_control',
				type: 'simple',
				name: 'Media control',
				text: '',
				presets: ['playpause', 'stopMedia', 'previousBookmark', 'nextBookmark', 'lastTenSeconds'],
			},
			{
				id: 'media_feedback',
				type: 'simple',
				name: 'Media feedback',
				text: '',
				presets: ['mediaState', 'mediaDuration', 'mediaPosition', 'mediaRemaining', 'mediaStartEndPoints'],
			},
		],
	},
	{
		id: 'file_section',
		name: 'File management',
		// optional description
		definitions: [
			{
				id: 'file_group_1',
				type: 'simple',
				name: 'File access configuration',
				description: 'When enabled, OSCPoint will scan a specific folder (the active folder) for .ppt and .pptx files.',
				presets: ['fileAccessEnabled', 'setActiveFolder', 'activeFolder'],
			},
			{
				id: 'file_selection_group',
				type: 'simple',
				name: 'File selection',
				description: 'Use these presets to navigate through the file list to select the file to open.',
				presets: ['plus1', 'plus10', 'minus1', 'minus10', 'selectedFileName', 'openFile'],
			},
		],
	},


	]
	return { structure, presets }
}
