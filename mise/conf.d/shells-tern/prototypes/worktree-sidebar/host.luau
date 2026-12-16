--!strict
-- Host half entry: runs in the session daemon of every host that installs this plugin.
require("./launcher")
require("./git-agent").install(tern)
