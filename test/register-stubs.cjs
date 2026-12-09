// Tests run against stand-ins for @companion-module/base, osc and companion-module-utils (test/stubs),
// so they need no Companion and no packages: the real InstanceBase only works inside Companion.
const Module = require('node:module')
const path = require('node:path')
const stubs = {
	'@companion-module/base': path.join(__dirname, 'stubs', 'companion-module-base.cjs'),
	osc: path.join(__dirname, 'stubs', 'osc.cjs'),
	'companion-module-utils': path.join(__dirname, 'stubs', 'companion-module-utils.cjs'),
}
const resolve = Module._resolveFilename
Module._resolveFilename = function (request, ...rest) {
	if (stubs[request]) return stubs[request]
	return resolve.call(this, request, ...rest)
}
