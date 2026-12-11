OSCPoint Rebel: the Zinc OSCPoint module, plus the Rebel additions. Pre-release, not yet tried on real PowerPoint machines.

New in 3.0.0-rebel.3

- **Network picked with tickboxes:** one tickbox per network this Companion computer is on, plus "Type the full IP". They work like radio buttons: ticking one hides the others; untick it to see them all again. (Companion has no radio-button field.) Your rebel.2 choices carry over.
- **Droid buttons go red when the Droid isn't there:** while a machine in a Droid button's Target has no OSCPoint Droid responding, the button goes red and names the machines ("No Droid: Backup"). Presses skip those machines, with a line in the log. New feedback **Droid: not responding**, new variables `droid_missing` (and per group) and `zoscp1_droid` (per machine).
- **More info lines** now say which section of the help to read (at the bottom of the connection page, or the ? button), instead of linking to GitHub. Companion can't link to a spot on its own page.

In 3.0.0-rebel.2: Save fix for upgraded connections, this computer's IPs, found on the network (via OSCPoint Droid), single-machine layout, a section per machine, OSCPoint Helper renamed OSCPoint Droid (download: https://github.com/nisted/oscpoint-droid/releases/latest ), the whole help on the connection page.
