# Project demos

Project index: https://neverwinla.github.io/

## MIMIC Universe

Live site: https://neverwinla.github.io/mimic-universe/

A trajectory viewer exported from `mimic-universe`, with an interactive overview of its extensible agent harness.
The first section automatically plays silent MP4 recordings of EHRQA, MedEnv and ICU early warning in sequence. Tabs select a recording; **查看完整轨迹** opens that exact case in the existing player below. **Harness 架构** scrolls to the architecture section. Playback pauses out of view, supports native video controls/fullscreen, and starts paused when reduced motion is requested.
The page replays recorded thinking and SQL character by character, then reveals tool responses and result rows. It supports play/pause, seeking, speed control, fullscreen, task filtering, complete model inputs and evaluation.

Click **播放轨迹** beside the task title to start. Display timing is chosen for readability; original runtime statistics are shown separately.

## Recorded demonstrations

`mimic-universe/assets/demos/` contains three silent H.264 MP4s, JPEG posters and a manifest identifying the exact source recordings and playback speeds. They are browser recordings of the existing Chinese player at 1440 × 810. EHRQA and MedEnv use 1× display playback, ICU uses 2×; all retain the recorded steps and final assessments. Clip timing is the viewer's presentation timing, not the original LLM runtime. No model or clinical tool is invoked during recording.

Regenerate against a local HTTP server with Playwright and an H.264-capable ffmpeg:

```bash
FFMPEG=/path/to/ffmpeg node mimic-universe/scripts/record_demos.cjs http://localhost:8765/mimic-universe/
node mimic-universe/tests/demos.browser.cjs http://localhost:8765/mimic-universe/
```

```text
index.html                 # Project index; forwards legacy #run= links
mimic-universe/index.html  # Harness overview and trajectory viewer
mimic-universe/assets/harness/ # Original SVG illustrations, task switcher, styles
```

Update `mimic-universe/index.html` and push to `main` to deploy the viewer. Add future projects in separate folders and link them from the root `index.html`. GitHub Pages serves the repository root; no build dependencies are needed.

Task links use `/mimic-universe/#run=aki__variant_2`. Old root links such as `/#run=aki__variant_2` automatically forward to the new path, preserving query parameters and the selected task.

## Harness overview

The task switcher changes the architecture **and** the trajectory viewer together:

- EHRQA: the original 13 clinical calculation trajectories, unchanged.
- MedEnv: all 5 recorded consultation trials. Doctor questions, LLM patient replies, examination results and submitted diagnoses have separate role icons. The replay shows the recorded responses, including missing exams and incorrect diagnoses (1/5 matched by the original judge).
- ICU early warning: 3 complete recordings from the 300-case test batch, selected by ascending case ID. The final panel shows each risk probability, reference label and cited evidence; these examples are not a new benchmark summary.

The overview supports keyboard tabs, collapse/expand, mobile horizontal scrolling, and a shortcut to the selected replay. Both URL parameters refer to the same task family, e.g. `#run=medenv__20000057&harness=medenv`. Legacy EHRQA links continue to work. A conflicting run ID is normalized to a case from the explicitly requested family. Switching stops playback, resets searches and filters, and remembers the last case in each family. Refreshing or changing the hash restores the selected family and case.

`assets/trajectory.js` implements the shared player. EHRQA data stays embedded in the page; `assets/trajectories/{medenv,icu}.json` loads on demand and is cached. Failed loads can be retried, and a late response from a previous selection cannot replace the current one.

The extra bundles are exported from the recorded `20261120T060711Z-medenv-d1be47` and `20261120T135146Z-icu-round-2177b5` batches:

```bash
python3 mimic-universe/scripts/export_harness_trajectories.py /path/to/mimic-universe/runs
```

The export preserves recorded clinical actions, observations, model-visible messages, timings and evaluation. It omits opaque provider `response_items`, local endpoints/paths and simulator-only case context. Replaying a trajectory does not call an LLM or run a clinical tool.

The doctor, patient, lab, and record icons are original vector drawings. Regenerate the shared diagrams with:

```bash
python3 mimic-universe/assets/harness/build_diagrams.py
```

The same MedEnv diagram is used in the presentation. Browser checks require an existing Playwright installation:

```bash
# Serve the repository over HTTP so on-demand JSON loading works.
python3 -m http.server 8765
# In another terminal:
node mimic-universe/tests/harness.browser.cjs http://localhost:8765/mimic-universe/
```

## Chinese trajectory display

Click **翻译为中文** in the playback controls to switch the current recording to Chinese; click **显示原文** to switch back. It works after completion or at any paused step, preserves the playback position, and keeps the selected language across cases and task families. It also works in fullscreen and in the detailed step view.

The translated layer covers recorded explanations, consultation questions/answers, examination reports, clinical text in tool results, diagnoses and ICU rationales. SQL, literal tool parameters, keys/IDs, units and numbers retain their recorded values. Raw model input, raw JSON and JSON downloads remain original.

Translations for all 21 published recordings are static files under `mimic-universe/assets/translations/`. Clicking the button only loads a local site asset; it does not call an LLM or send records to an external translation service. Rendering uses exact source-string matching and escapes text in both languages.

To regenerate, reuse the published translations and translate any new text through the existing authoring proxy:

```bash
python3 mimic-universe/scripts/build_translations.py --endpoint http://127.0.0.1:4141/v1 --model gpt-6.1-sol
node mimic-universe/tests/translation.browser.cjs http://localhost:8765/mimic-universe/
```

The export checks all Arabic numeric tokens against the source. Review clinical terminology, negation, units and uncertainty in new translations before publishing.
