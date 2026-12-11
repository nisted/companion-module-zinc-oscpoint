# OSCPoint - an OSC API for PowerPoint

Full documentation for OSCPoint is available at [https://github.com/phuvf/oscpoint](https://github.com/phuvf/oscpoint).

See also [HELP.md](./companion/HELP.md) and [LICENSE](./LICENSE).

## OSCPoint Rebel (this fork, branch `rebel-point`)

A Rebel version of the Zinc OSCPoint module, one of [the Rebels](https://github.com/nisted/companion-modules):

- several PowerPoint machines (main, backup...) in one connection, with groups, per-machine delays and step-up when the top machine goes quiet
- real connection status, main/backup sync inside the connection, and [OSCPoint Droid](https://github.com/nisted/oscpoint-droid/releases/latest) (custom shows, go to build, notes scroll and size, VT timer, found on the network)
- Set connection settings with Change back, tooltips on every field, existing buttons carried over

The help shown at the bottom of the connection page comes from `companion/HELP.md`: after editing it run `node tools/sync-help.cjs`. Tests run without Companion: `yarn test` (stand-ins in `test/stubs`, pretend OSCPoint machines on 127.0.0.2 and 127.0.0.3). A push to `rebel-point` with a new `package.json` version publishes it (see `.github/workflows/package-rebel.yaml`).

To do for next release: Use tags in the vX.Y.Z format

## Changelog

### v1.0.3

- Fixed some graphics for media control presets
