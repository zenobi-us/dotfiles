---
schemaVersion: collect-evidence/v2
kind: case
---
# Case homepage

Review the public Dotfiles homepage in its initial state

## Step homepage.1

Open the public Dotfiles homepage without signing in.

Expected: null

Observed: Page loaded.

Assertion: not-applicable

## Step homepage.2

Confirm the browser remains on the requested homepage.

Expected: {"text":null,"visible":null,"url":"^https://zenobi-us\\.github\\.io/dotfiles/?$"}

Observed: URL matched: https://zenobi-us.github.io/dotfiles/

Assertion: passed

## Step homepage.3

Confirm the homepage main content is visible.

Expected: {"text":null,"visible":true,"url":null}

Observed: Present, as required.

Assertion: passed

## Step homepage.4

Capture the complete homepage for feedback without activating any controls.

Expected: null

Observed: Rendered.

Assertion: not-applicable

![Capture 1 for step homepage.4](media/step-004-step-homepage-004-homepage-initial--capture-001--capture-001.png)

Limits: Capture time and viewport are unknown when the driver did not record them.; Only executed expect evidence with assertionPassed=true can establish a passing assertion.

