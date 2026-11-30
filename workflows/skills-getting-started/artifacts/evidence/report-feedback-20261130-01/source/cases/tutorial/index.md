---
schemaVersion: collect-evidence/v2
kind: case
---
# Case tutorial

Review the first read-only tutorial step and its prompt.

## Step tutorial.1

Open the report at the first-ticket tutorial.

Expected: null

Observed: Page loaded.

Assertion: not-applicable

## Step tutorial.2

Scroll to the first tutorial step.

Expected: null

Observed: Scrolled into view.

Assertion: not-applicable

## Step tutorial.3

Check that the first step provides a read-only context prompt.

Expected: {"text":"Do not initialize or migrate storage.","visible":null,"url":null}

Observed: Captured before expect.; Found text: Locate the contextSend this prompt in OMP:OMP prompt · read-onlyCopy promptUse shared-context to report this repository’s alignment root and route table. Do not initialize or migrate storage.Look for: the alignment root and separate routes for tickets, initiatives, workflows, and evidence. “Mixed” is valid; it does not mean an error.What if the repository is not configured?Stop this lesson and follow Set up a repository. Return after setup reports successful verification. Do not initialize storage merely to make a missing path exist.

Assertion: passed

![Capture 1 for step tutorial.3](media/step-003-step-tutorial-003-tutorial-context-step--capture-001--capture-001.png)

![Capture 2 for step tutorial.3](media/step-003-step-tutorial-003-tutorial-context-step--capture-002--capture-002.png)

Limits: Capture time and viewport are unknown when the driver did not record them.; Only executed expect evidence with assertionPassed=true can establish a passing assertion.

