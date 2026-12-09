// OSCPoint Rebel: a tooltip for every option of the original actions and feedbacks
// (what it does, the values it takes, the default). Wording of labels is left as upstream.

const T = {
	// ---- actions ----
	'syncToSource.sourceSlide':
		"The slide to go to, usually another connection's variable, e.g. $(Main:currentSlide). For machines in this connection, use 'Sync: bring machines into step' instead. Default: $(Main:currentSlide).",
	'syncToSource.sourceBuild': 'The build to go to on that slide, e.g. $(Main:buildPosition). 0 = before the first build. Default: $(Main:buildPosition).',
	'syncToSource.sourceState':
		'Optional: the other show\'s state (edit / running / paused), e.g. $(Main:state), so start, end and pause can be copied. Default: $(Main:state).',
	'syncToSource.mirrorStartStop':
		'On (default): ends this show when the other ends, starts it at the right slide if it isn\'t running, and copies pause and resume. Off: slide and build only.',
	'syncToSource.useHelper':
		'Off (default): steps through builds with Next/Previous. On: when the OSCPoint Helper is responding, jumps straight to the slide and build.',
	'syncToSource.stepDelay': 'Gap between each Next or Previous when stepping through builds, 0 to 1000 ms. Default: 30.',
	'syncToSource.startDelay': 'How long to wait after starting a show before stepping to the build, 0 to 10000 ms. Default: 1000.',
	'openMatchingPresentation.fileName':
		'The presentation to open from the active folder, usually another connection\'s variable, e.g. $(Main:presentationName). Without .ppt/.pptx it is matched against the active folder list. Default: $(Main:presentationName).',
	'helperCustomShowStart.endRunning': 'On (default): ends a running slide show before starting the custom show. Off: starts it anyway.',
	'helperGotoBuild.slide': 'Slide number to go to first. Blank (default): stay on the current slide.',
	'helperGotoBuild.build': 'The build (click) to jump to on that slide, 0 = before the first build. Default: 1.',
	'helperNotesScroll.dir':
		'Down / Up scroll by the number of lines below; Page down / Page up by a page; To top / To bottom jump to the start or end of the notes. Default: Down.',
	'helperNotesScroll.lines': 'How many lines to scroll for Down / Up, 1 to 50. Default: 1.',
	'helperNotesFont.dir': 'Larger or Smaller: presses Presenter View\'s own text size buttons. Default: Larger.',
	'helperNotesFont.times': 'How many presses, 1 to 10. Default: 1.',
	'helperOverlay.action':
		'Enable / Hide / Toggle the VT remaining-time box; Bigger / Smaller resize it; Positioning mode shows a placeholder so it can be dragged into place. Default: Toggle.',
	'goto_slide_number.slideNumber': 'The slide to go to in the running slide show, 1 or more. Default: 1.',
	'goto_section.sectionName': 'The section to jump to (its first slide), exactly as named in PowerPoint, capitals included. Default: Default Section.',
	'hide_slide.slideNumber': 'The slide to hide from the slide show, 1 or more. Default: 1.',
	'unhide_slide.slideNumber': 'The slide to show again in the slide show, 1 or more. Default: 1.',
	'start_slideshow.startPosition':
		'Top: from the first slide. Current slide: from the slide selected in PowerPoint. Slide number / Named section: from the one given below. Default: Top.',
	'start_slideshow.sectionName': 'Only used when Start from is Named section: the section name, exactly as in PowerPoint. Default: Default Section.',
	'start_slideshow.slideNumber': 'Only used when Start from is Slide number: the slide to start on, 1 or more. Default: 1.',
	'black_screen.action': 'Toggle (default), On or Off: the black screen in the running slide show.',
	'white_screen.action': 'Toggle (default), On or Off: the white screen in the running slide show.',
	'laser.action': 'Toggle (default), On or Off: the laser pointer in the running slide show.',
	'setWallpaper.width': 'Width of the slide image exported for the wallpaper, in pixels. Default: 1920.',
	'setWallpaper.height': 'Height of the slide image exported for the wallpaper, in pixels. Default: 1080.',
	'slideShowPauseResume.action': 'Pause (default) or Resume an auto-advancing slide show.',
	'mediaTransport.action': 'Play/pause toggle (default), Play, Pause or Stop for the video or audio on the current slide.',
	'mediaBookmarks.action': 'Next (default) or Previous bookmark in the current slide\'s video or audio.',
	'mediaGotoTime.type':
		'From clip start point / Before clip end point / Forward / Rewind use the milliseconds below; %age of way through clip uses the percent. Default: From clip start point.',
	'mediaGotoTime.posMs': 'Milliseconds, used for every Reference except %age. Default: 1000.',
	'mediaGotoTime.posPercent': 'Only used when Reference is %age: how far through the clip, 0 to 100. Default: 50.',
	'enableActions.action': 'Enable (default) or Disable OSC actions in OSCPoint. Once disabled, OSCPoint only answers Enable.',
	'enableFeedbacks.action': 'Enable (default) or Disable OSC feedbacks from OSCPoint. With feedbacks off a machine shows as offline.',
	'openFile.fileName': 'A .ppt or .pptx file in the active folder on the PowerPoint machine, exactly as named. Default: my_presentation.pptx.',
	'activatePresentation.fileName': 'An open presentation to switch to, by file name. Default: my_presentation.pptx.',
	'closeFile.fileName': 'The open presentation to close, by file name. Blank: the active presentation. Default: my_presentation.pptx.',
	'closeFile.unsavedAction':
		'Abort (default): don\'t close if there are unsaved changes. Save: save over the original then close. Force: close and lose the changes.',
	'setActiveFolder.folder': "Folder on the PowerPoint machine, relative to the user's home folder, e.g. Desktop\\myfolder\\oscpoint. Created if missing.",
	'changeFileIndex.action': 'Moves the selected file in the active folder list: up or down by 1 or 10. Default: up 1.',
	'changePresentationIndex.action': 'Moves the selected open presentation: up or down by 1 or 10. Default: up 1.',
	// ---- feedbacks ----
	'syncMismatch.sourceSlide': "The other machine's slide, e.g. $(Main:currentSlide). On while this machine's slide differs. Default: $(Main:currentSlide).",
	'syncMismatch.sourceBuild': "The other machine's build, e.g. $(Main:buildPosition). On while this machine's build differs. Default: $(Main:buildPosition).",
	'showState.state': 'On while PowerPoint is in this state: Edit (no show), Slide show running, or paused. Default: Edit.',
	'mediaState.state': 'On while the current slide\'s video or audio is Playing (default), Paused, Stopped or Not ready.',
	'fileAccess.state': "On while OSCPoint's \"Allow file system access\" is Enabled (default) or Disabled on the PowerPoint machine.",
	'slideProgressBars.type': 'Slide progress through presentation (default), or In-slide build progress.',
	'mediaProgressBar.type': 'Count up: the bar fills from the left (default). Count down: the bar shrinks to the right.',
}

/** Give every option of an original action/feedback its tooltip, and a real dropdown default */
function addTooltips(kind, id, options) {
	return (options ?? []).map((o) => {
		const out = { ...o }
		const tip = T[`${id}.${o.id}`]
		if (tip && !out.tooltip) out.tooltip = tip
		// Companion 5: a dropdown default has to be one of its choices
		if (out.type === 'dropdown' && Array.isArray(out.choices) && out.choices.length && !out.allowCustom) {
			if (!out.choices.some((c) => c.id === out.default)) out.default = out.choices[0].id
		}
		return out
	})
}

module.exports = { addTooltips, Tooltips: T }
