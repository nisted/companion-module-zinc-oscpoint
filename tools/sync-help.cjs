// Copies companion/HELP.md into rebel/help-text.js, so the connection page can show the whole help.
// Run: node tools/sync-help.cjs   (a test checks the two match)
const fs = require('node:fs')
const path = require('node:path')

const HelpUrl = 'https://github.com/nisted/companion-module-zinc-oscpoint/blob/rebel-point/companion/HELP.md'

function helpForPage(markdown) {
	// links within the help point at GitHub, since the connection page has no anchors
	return markdown.replace(/\]\(#([^)]+)\)/g, `](${HelpUrl}#$1)`)
}

function render(markdown) {
	return (
		'// Made by tools/sync-help.cjs from companion/HELP.md. Edit HELP.md, then run: node tools/sync-help.cjs\n' +
		`module.exports = ${JSON.stringify(helpForPage(markdown))}\n`
	)
}

const root = path.join(__dirname, '..')
const helpFile = path.join(root, 'companion', 'HELP.md')
const outFile = path.join(root, 'rebel', 'help-text.js')

if (require.main === module) {
	fs.writeFileSync(outFile, render(fs.readFileSync(helpFile, 'utf8')))
	console.log('rebel/help-text.js updated')
}

module.exports = { render, helpFile, outFile }
