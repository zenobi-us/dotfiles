---
schemaVersion: collect-evidence/v2
kind: case
---
# Case expanded-report

Review the entire report as one full-page image with every disclosure expanded.

## Step expanded-report.1

Open the local skills report.

Expected: null

Observed: Page loaded.

Assertion: not-applicable

## Step expanded-report.2

Select Expand all details.

Expected: null

Observed: Clicked.

Assertion: not-applicable

## Step expanded-report.3

Check that no disclosure remains closed.

Expected: {"text":null,"visible":false,"url":null}

Observed: Absent, as required.

Assertion: passed

## Step expanded-report.4

Check that the report footer is present.

Expected: {"text":"Resolve → clarify → record → inspect → deliver.","visible":null,"url":null}

Observed: Found text: Resolve → clarify → record → inspect → deliver.Back to overview ↑

Assertion: passed

## Step expanded-report.5

Return to the report heading and capture the complete expanded page.

Expected: null

Observed: Scrolled into view.

Assertion: not-applicable

![Capture 1 for step expanded-report.5](media/step-005-step-expanded-report-005-entire-expanded-report--capture-001--capture-001.png)

Limits: Capture time and viewport are unknown when the driver did not record them.; Only executed expect evidence with assertionPassed=true can establish a passing assertion.

