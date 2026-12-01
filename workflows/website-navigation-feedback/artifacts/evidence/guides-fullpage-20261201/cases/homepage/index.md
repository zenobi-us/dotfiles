---
schemaVersion: collect-evidence/v2
kind: case
---
# Case homepage

Capture the homepage for Guides navigation and Reference feedback.

## Step homepage.1

Open the public Dotfiles homepage at the Guides anchor.

Expected: null

Observed: Page loaded.

Assertion: not-applicable

## Step homepage.2

Check that the homepage is visible.

Expected: {"text":null,"visible":true,"url":null}

Observed: Present, as required.

Assertion: passed

## Step homepage.3

Record the loaded homepage and capture its complete scrolling content.

Expected: null

Observed: Read: Skip to documentation[ df ] dotfilesIntroGuidesMise modulesAgent bundlesGitHub ↗Workstation configuration / field guideManaged with miseA personal development environmentdotfilesOne checkout. Shells, tools, and agent workflows.Cross-platform configuration for Zsh on Linux and macOS, PowerShell on Windows, and development tools managed by mise. Follow the setup, find a module, or read how the agent bundles work.Start the setup ↓Personal configuration, not a separate distribution. Review the bootstrap plan before applying changes to your machine.01Get startedInstall mise and inspect the bootstrap.↓02How-to guidesApply selected parts and refresh your setup.↓03ReferenceFind configuration, commands, and design rules.↓01Learning-orientedGet startedInspect first. Apply when the plan matches your machine.Install miseOn Linux or macOS, install mise, open a new shell, and check its version. Review the installer before running it.
curl https://mise.run | sh
mise --version

On Windows, use winget install --exact --id mise.run. See the Windows setup guide for required features and environment configuration.Inspect the configurationClone to the stable configuration path. These commands inspect the plan without applying it.
git clone https://github.com/zenobi-us/dotfiles.git \
  "$HOME/.local/share/dotfiles"
cd "$HOME/.local/share/dotfiles"
mise trust
mise bootstrap --dry-run

Use an existing checkout if that path is already present. Bootstrap can install packages and replace deployed configuration links; keep backups of your current setup.Apply the reviewed planmise bootstrap --yes

On Linux and macOS, open a new Zsh process after shell files change: exec zsh. The managed .zshenv sets MISE_GLOBAL_CONFIG_ROOT for later bootstrap runs.02Task-orientedHow-to guidesChange only the part you need.Refresh configuration linksApply dotfiles without reinstalling every tool.
mise bootstrap --only dotfiles --yes
Install tools or refresh agent setupmise bootstrap --only tools --yes
mise run bootstrap-agent
Check what is missingmise bootstrap status
mise bootstrap status --missing
mise bootstrap plan
View a local Markdown filemarkdown-view ./path/to/file.md

The command prints a local browser URL. Frontmatter plugins execute with your permissions; view only trusted files.Engineering skillsLearn to locate context, plan work, manage tickets, and deliver changes through independent review.
Read all nine sections on one page. Use section links to jump between tasks, expand details as needed, or expand everything to read the complete guide. The Markdown chapters remain separate source files.
Start using engineering skills.03Information-orientedReferenceGo from the guide to the source.Repository guide ↗Installation, platform setup, and common commands.Agent bundles ↗Skills, agents, hooks and manifests in each agent bundle, and how Claude Code, OMP, Pi and Zot load them.Root configuration ↗The repository's mise entry point.Configuration modules ↗Shells, development tools, assets, and agent bundles.Design reference ↗The copied finance design contract: palette, typography, and compact layouts.UI foundation ↗The copied finance UI reference, including component and interaction rules.Design system ↗The website visual language, page-kind guidance, and live React component catalogue.[ df ]dotfilesRepository-backed workstation setup, agent tooling, and documentation.WorkstationGet startedGuidesReferenceMise modulesAgent bundlesEngineering skillsDesign systemOverviewPage kindsComponentsSourceGitHub repository↗Website source↗Repository guide↗zenobi-us / dotfilesBack to top ↑

Assertion: not-applicable

![Capture 1 for step homepage.3](media/step-003-step-homepage-003-homepage-fullpage--capture-001--capture-001.png)

Limits: Capture time and viewport are unknown when the driver did not record them.; Only executed expect evidence with assertionPassed=true can establish a passing assertion.

