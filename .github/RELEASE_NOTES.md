OSCPoint Rebel: the Zinc OSCPoint module, plus the Rebel additions. Pre-release, not yet tried on real PowerPoint machines.

New in 3.0.0-rebel.1

- **Several PowerPoint machines in one connection** (default 3, as many as you like). Each machine has a fixed name (ZOSCP1, ZOSCP2...) used by buttons and variables, and a name of your own (Main, Backup...) shown everywhere else.
- **Groups** with a priority order, and a **Target** on every action and feedback. The top connected machine fires straight away, the others after their delay; if the top one goes quiet the next connected one steps up with no delay.
- **Delay time (ms)** per machine, overridable per action: 0 or more, no upper limit.
- **One shared feedback port** (default 35550), machines told apart by their IP; any machine can have its own port instead. Remote port, Helper port and connection timeout are set once for every machine, and any machine can have its own.
- **Feedbacks and main variables** follow the top connected machine; every machine also has its own copy of every variable plus a status variable.
- **Sync inside the connection**: bring a machine or group into step (slide, build, show start/end/pause) with any machine, by default the group's top machine; open that machine's presentation on the others; an out-of-step feedback per machine. The old cross-connection sync actions still work.
- **Set connection settings**: pick the whole connection or one machine; anything it sets shows on the connection page with a Change back switch; impossible values are skipped and logged.
- Tooltips on every option and connection field; machine status presets; existing buttons carry over and keep going to machine 1 unless you say otherwise.
- Fixed: with a connection timeout under 5 seconds, a quiet machine was marked offline before it had been asked to reply.
