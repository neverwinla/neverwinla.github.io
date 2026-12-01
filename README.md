# Project demos

Project index: https://neverwinla.github.io/

## MIMIC Universe

Live site: https://neverwinla.github.io/mimic-universe/

A trajectory viewer exported from `mimic-universe`, with an interactive overview of its extensible agent harness.
The page replays recorded thinking and SQL character by character, then reveals tool responses and result rows. It supports play/pause, seeking, speed control, fullscreen, task filtering, complete model inputs and evaluation.

Click **播放轨迹** beside the task title to start. Display timing is chosen for readability; original runtime statistics are shown separately.

```text
index.html                 # Project index; forwards legacy #run= links
mimic-universe/index.html  # Harness overview and trajectory viewer
mimic-universe/assets/harness/ # Original SVG illustrations, task switcher, styles
```

Update `mimic-universe/index.html` and push to `main` to deploy the viewer. Add future projects in separate folders and link them from the root `index.html`. GitHub Pages serves the repository root; no build dependencies are needed.

Task links use `/mimic-universe/#run=aki__variant_2`. Old root links such as `/#run=aki__variant_2` automatically forward to the new path, preserving query parameters and the selected task.

## Harness overview

The overview switches between EHRQA, MedEnv simulated consultations, and ICU early warning. It shows the shared agent loop and the task-specific case input, tools, and evaluator. The MedEnv view distinguishes the doctor agent from the LLM patient and examination simulators. These are architecture illustrations; the recorded EHRQA trajectories below remain unchanged.

The overview supports keyboard tabs, collapse/expand, mobile horizontal scrolling, and a shortcut to the existing replay. `#run=sofa__variant_0&harness=medenv` selects a task and an architecture view independently.

The doctor, patient, lab, and record icons are original vector drawings. Regenerate the shared diagrams with:

```bash
python3 mimic-universe/assets/harness/build_diagrams.py
```

The same MedEnv diagram is used in the presentation. Browser checks require an existing Playwright installation:

```bash
node mimic-universe/tests/harness.browser.cjs mimic-universe/index.html
```
