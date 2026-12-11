## OSCPoint Rebel: PowerPoint, but you drive it over OSC

OSCPoint is a PowerPoint add-in that lets you control PowerPoint on Windows using Open Sound Control (OSC). This Rebel version runs **several PowerPoint machines from one connection**: a main, a backup, a spare, as many as you like.

You'll need the free add-in downloaded and installed on each of your show machines. Everything you need is at the link below:

https://github.com/phuvf/oscpoint

### Machines, groups and targets

Each PowerPoint machine on the connection is a **machine**. Every machine has two names:

- a **fixed name**, ZOSCP1, ZOSCP2, ZOSCP3 and so on, which never changes. Buttons and variables use it behind the scenes, so renaming a machine breaks nothing.
- a **name of your own** (Main, Backup, Spare...), shown in dropdowns, the Target field, logs and status. Defaults: Main, Backup, Backup 2.

**Number of PowerPoint machines** sets how many there are (default 3, no real limit). Raise it, Save, then close and reopen the connection page to see the new ones. A machine with no IP isn't used.

**Just the one machine?** Set the number to 1 and everything about groups, targets and delays disappears: the connection page shows only what one machine needs, and actions and feedbacks lose their Target and Delay fields. The sync actions and the out-of-step feedback go too (nothing to sync with). Raise the number again and it all comes back, settings intact.

Each machine has its own section on the connection page, headed by a bar with its fixed name and your name for it.

Machines go in **groups**, in priority order. Group 1 starts as **Show** with machines `1, 2` (Main first, then Backup). There's also a built-in group **All** (every machine, in slot order). **Default group** picks which group a button uses when its Target is "Default group"; it starts as All.

Every action and feedback has a **Target**:

- **Default group** (the default for new buttons), **All machines**, any of your groups, or one machine.
- **Older button: as the connection page says**: what buttons made before this version get. They go to machine 1, as they always did, unless you set **Older buttons go to** to the default group.
- As an expression it can be a group name, a machine's own name, its fixed name (ZOSCP2) or a slot number.

**How a press fires:** the top connected machine of the group fires straight away. The others fire after their **Delay time (ms)** (set per machine on the connection page, default 0). Each action has its own **Delay time (ms)** too, which replaces the machines' own delays for that button; leave it on "Each machine's own delay" to use the connection page. Any number 0 or more, no upper limit; text and negative numbers are logged and ignored.

**Step-up:** if the top machine goes quiet, the next connected one in the group steps up and fires with no delay. Offline machines are left out.

**Feedbacks** show the top connected machine of their Target. The **main variables** (`$(OSCPoint:currentSlide)` and the rest, same names as before) follow the top connected machine of the default group.

### Setting each machine's IP

Three ways, top one wins:

1. **PowerPoint machine (found on the network)**: machines running OSCPoint Droid (see its section below) announce themselves, and show up in this list. Pick one and you're done. Machines 1 to 8 have this list. **Manual** (the default) means use the fields below.
2. **Network** tickboxes plus **Last number of the IP**: there's a tickbox for each network this Companion computer is on, shown as the first three numbers of the IP (for example `10.66.200.…`). Tick the one the PowerPoint machine is on and type its last number (21 for 10.66.200.21). Ticking one hides the others, so only one can be picked; untick it to see them all again. A network saved earlier that this computer isn't on any more still shows, marked "not on this computer".
3. **Type the full IP**: tick it and type the whole address (or a host name) into **Remote IP**.

With nothing ticked (and nothing found on the network), the machine has no IP and isn't used.

A machine set up before this version keeps its IP as "Type the full IP". The **This Companion computer** line near the top of the connection page shows this computer's own IPs: that's where each PowerPoint machine's OSCPoint ribbon should send its feedback.

An IP set by the **Set connection settings** action wins over all three until you use its **Change back** switch.

### Connection status: no fibbing

UDP doesn't do handshakes, so just opening a port proves nothing. A machine only counts as **connected** once OSCPoint actually replies.

- **OK**: every machine with a Remote IP is replying.
- **Warning**: some machines are replying, some aren't (the message lists which, and why).
- **Connecting / Connection failure**: none are replying yet. Is PowerPoint open, is the IP right, are the ports right?

When a machine goes quiet, I give OSCPoint a nudge (a feedback refresh request) before its timeout runs out. **Connection timeout** (default 10 seconds, 0 to 120) is how long it can stay silent before it's marked offline and the next machine steps up. **0** turns the check off: a machine counts as connected as soon as it has an IP.

You'll need OSC feedbacks switched on in OSCPoint for any of this to work. No feedback, no replies, no OK.

### Ports

| Setting | Default | What it's for |
| --- | --- | --- |
| Feedback port | 35550 | Where every machine sends its feedback (set on each machine's OSCPoint ribbon tab, with this Companion computer's IP). Machines are told apart by their IP. |
| Remote port | 35551 | OSCPoint's own port on each machine. |
| OSCPoint Droid port | 35553 | OSCPoint Droid's port on each machine. 0 = not used. |

These are set once for every machine. With more than one machine, two switches on each machine let it have its own instead:

- **Own feedback port**: the machine sends its feedback to its own port.
- **Own remote port / OSCPoint Droid port / timeout**: the machine uses its own three.

Feedback from an IP that isn't one of the machines is ignored (once, with a note in the log). If there's only one machine on a port, I don't fuss about its IP.

### Main and backup: keeping machines in step

With main and backup on the same connection, every button already goes to both. Sync is for when they drift (someone pressed something on one, a machine restarted).

#### Action: Sync: bring machines into step

Moves every connected machine of the **Target** to the same slide and build as the **Sync to** machine.

| Option | Default | What it does |
| --- | --- | --- |
| Target | Default group | The machines to bring into step. The Sync to machine itself is left alone. |
| Sync to | Top connected machine of the Target's group | The machine the others follow. Any machine can be picked. |
| Also mirror start / end / pause of the slide show | On | If the Sync to machine's show has ended, the others end theirs. If theirs isn't running, it starts at the right slide. Pause and resume are copied too. |
| Use OSCPoint Droid to jump straight to the build | Off | Where a machine's OSCPoint Droid is responding, jumps straight to the slide and build instead of stepping through each build. |
| Delay between build steps (ms) | 30 | Gap between each Next or Previous when stepping through builds. 0 to 1000. |
| Wait after starting slide show (ms) | 1000 | How long to wait after starting a show before stepping to the build. 0 to 10000. |

How it gets there: same slide, different build, it steps forwards or backwards; different slide, it goes to the slide then steps to the build. Several syncs close together queue up rather than trip over each other.

**Making it follow automatically:** add a Companion trigger with the event **On variable change** for `$(OSCPoint:currentSlide)`, `$(OSCPoint:buildPosition)` and `$(OSCPoint:state)` (swap OSCPoint for your connection's label), and the action **Sync: bring machines into step**. Or just put it on a button for a manual "sync now".

#### Action: Sync: open the Sync to machine's presentation

Opens the presentation the Sync to machine has open, from each Target machine's own active folder (or switches to it if it's already open). File access must be enabled in OSCPoint on those machines.

#### Feedback: Sync: machine out of step

Goes red (white text) while the **Machine** (default ZOSCP2) isn't on the same slide and build as the **Sync to** machine (default ZOSCP1).

#### The old cross-connection sync

**Sync: follow another connection**, **Open presentation matching another connection** and **Sync: out of step with source connection** still work, for buttons that follow a separate OSCPoint connection through fields like `$(Main:currentSlide)`. For machines on this connection, the actions above are simpler.

### OSCPoint Droid: the optional extra

OSCPoint Droid (it used to be called OSCPoint Helper) is a little Windows tray app that runs on each PowerPoint machine, alongside OSCPoint. It's part of this Rebel, not OSCPoint itself. It adds:

- custom slide shows
- go to a build directly (no flash-through)
- Presenter View notes: scrolling and text size
- a VT remaining-time overlay
- **found on the network**: the machine announces itself, so it turns up in the connection page's "found on the network" list

**Download it here: [OSCPoint Droid, latest version](https://github.com/nisted/oscpoint-droid/releases/latest).** Grab `OSCPointDroid.exe` and run it on each PowerPoint machine. It's a single file, no installer, no fuss. It needs Windows 10 (1809 or later) or Windows 11. It sits in the system tray. Right-click it for **Open settings file**, where you can change its port (`ListenPort`, default 35553) or switch the network announcement off (`Announce`: false), then restart it. To have it start with Windows, put a shortcut to it in the Startup folder. Already running the old OSCPoint Helper? Close it and run the Droid instead: it picks up the Helper's settings.

Nothing else needs installing: OSCPoint itself (the PowerPoint add-in) does the rest. Without the Droid, everything except the list above still works.

The Droid lives at each machine's IP, on the **OSCPoint Droid port** (default 35553; 0 = not used, and Droid actions are ignored with a warning). Its replies come back on the feedback port. I ping each machine's Droid every 5 seconds; if one goes quiet for 12 seconds it's marked offline.

Droid actions go to their **Target** machines like every other action. The custom show dropdown is filled from the machine the main variables follow.

**Droid: start custom slide show**: starts a named custom show (Slide Show > Custom Slide Show in PowerPoint). **Custom show**: pick from the list, type a name, or use a variable. **End any running slide show first**: default on.

**Droid: refresh custom show list**: asks for the latest list.

**Droid: go to build (no flash-through)**: **Slide** (blank = current, the default) and **Build** (0 = before the first build; default 1).

**Droid: scroll Presenter View notes**: **Direction** (Down, Up, Page down, Page up, To top, To bottom; default Down) and **Lines** (1 to 50, default 1). On a rotary, put Down on rotate right and Up on rotate left.

**Droid: Presenter View notes text size**: **Size** (Larger or Smaller; default Larger) and **Steps** (1 to 10, default 1).

**Droid: VT remaining-time overlay**: **Action** (Enable, Hide, Toggle, Bigger, Smaller, Positioning mode on, Positioning mode off; default Toggle).

**Feedback: Droid: OSCPoint Droid is responding**: green while the Target machine's Droid is online.

**When a Droid isn't responding:** the module knows, per machine (the ping above). A Droid button whose Target includes a set-up machine with no Droid responding goes **red**, and its text says which: for example "Custom show / No Droid: / Backup". With one machine it just says "No Droid". It goes back to normal once every machine in its Target has its Droid. Pressing it still works on the machines whose Droid is responding; the others are skipped, with a line in the log. The Droid presets have this built in; add **Feedback: Droid: not responding** (with a Target) to give your own buttons the same look, and use `$(OSCPoint:droid_missing)` in the text.

| Variable | What's in it |
| --- | --- |
| `helperStatus` | Droid status: offline / no-powerpoint / powerpoint / slideshow, or "not used" when its port is 0. (The variable names haven't changed, so existing buttons keep working.) |
| `helperVersion` | Droid version. |
| `customShows` | JSON list of the custom slide show names. |
| `customShowCount` | Number of custom slide shows in the active presentation. |
| `droid_missing` | Machines of the default group with no Droid responding, by name (blank when they all have one). Also `all_droid_missing` and `g1_droid_missing` per group. |
| `zoscp1_droid` | yes / no / not used (Droid port 0) / not set up, for each machine. |

### Changing the connection from a button, a trigger or a variable

Use the **Set connection settings** action.

1. **Settings of**: the whole connection (default), or one machine. Only that one's fields show.
2. Fill in only what you want to change (variables and expressions welcome). Blank = leave as is.
3. To follow a variable, make a trigger on **variable changed** for that variable, with **Set connection settings** as its action.

Whole connection: Default group, Older buttons go to, Feedback port, Remote port, OSCPoint Droid port, Connection timeout. Each machine: Name, Remote IP, Delay time, Own feedback port (on/off) and its number, Own remote port / OSCPoint Droid port / timeout (on/off) and the three values. Setting a Remote IP this way overrides the found-on-the-network and Network choices until you use Change back.

When it runs, I write the new values into the connection and reconnect only the machines that changed. Anything that isn't sensible is skipped, with a note in the log: an IP or host name with odd characters, a port that isn't a whole number from 1 to 65535 (0 to 65535 for the OSCPoint Droid port, 0 = not used), a timeout outside 0 to 120 seconds, a negative delay, or on/off that isn't on or off.

Anything the action has set shows on the connection page as *set by an action*, with a **Change back** switch beside it. Switch it on and Save to go back to what was there before the action changed it. Buttons from the earlier version of this action carry over: their fields move to machine 1 and the connection.

### Variables

Every variable the module had before is still there, following the top connected machine of the default group. On top of that:

| Variable | What's in it |
| --- | --- |
| `zoscp1_currentSlide`, `zoscp2_state`... | Every variable again for each machine, starting with its fixed name. |
| `zoscp1_status` | Not set up / Offline / Connected / Top of (groups). |
| `zoscp1_name`, `zoscp1_host` | The machine's name and Remote IP. |
| `follow`, `follow_name` | The machine the main variables follow. |
| `all_top`, `g1_top` (and `_name`) | The top connected machine of All and of each group. |

### Presets

- **Machines**: the machine the main variables follow; for each machine, a status button (red when offline, green when connected, brighter green when it's the top machine of the default group) and its slide and build.
- **Main / backup sync**: Sync now (red while ZOSCP2 is out of step with ZOSCP1), ZOSCP1 vs ZOSCP2, Open the top machine's presentation on the others, Open then sync.
- **OSCPoint Droid** (red with "No Droid" and the machines' names while a Droid isn't responding), **Basics**, **Media control**, **File management**: as before, going to the default group.

The presets use `$(OSCPoint:...)`; Companion swaps in your connection's label.

### Upgrading from the single-machine module

Your existing connection becomes machine 1 (ZOSCP1): its Remote IP (as "Type the full IP"), and its ports and timeout become the "every machine" settings. Machines 2 and 3 start blank. Anything new gets its default, and it's saved straight away, so the connection page's Save button works first time. Existing buttons keep going to machine 1. Point them at a group when you're ready (or set **Older buttons go to** to the default group to move them all at once).

### Psst. This one's got mates. 🍹

This tweaked OSCPoint module is part of a little crew of Companion modules: some brand new, some old favourites given a good tweak. Want to know who else is in the crew, or grab the freshest version of each one? It's all here: [github.com/nisted/companion-modules](https://github.com/nisted/companion-modules)
