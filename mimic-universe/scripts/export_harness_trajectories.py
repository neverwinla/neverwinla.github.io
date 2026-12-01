"""Export recorded MedEnv trials and three ICU test examples for the task switcher.

Usage: python3 export_harness_trajectories.py /path/to/mimic-universe/runs
Clinical statements, tool calls, observations, timings and evaluation are unchanged.
Opaque provider response_items, local endpoint/path fields and simulator-only case
context are omitted; model-visible messages retain their recorded content.
"""
import argparse
import json
from pathlib import Path

BATCHES = {'medenv': '20261120T060711Z-medenv-d1be47',
           'icu': '20261120T135146Z-icu-round-2177b5'}
TITLES = {'20000019': '发热', '20000024': '乏力、腹泻', '20000057': '跌倒后不适',
          '20000200': '头部外伤', '20000239': '胸痛'}

def clean(value):
    if isinstance(value, dict):
        return {k: clean(v) for k, v in value.items()
                if k not in {'response_items', 'model_endpoint', 'batch_dir'}}
    if isinstance(value, list):
        return [clean(v) for v in value]
    return value

def export(source, output):
    for route, batch in BATCHES.items():
        root = source / batch
        evaluations = {str(r['case_id']): r for r in
                       map(json.loads, (root / 'results.jsonl').read_text().splitlines())}
        directories = sorted(p.parent for p in root.glob('*/trajectory.jsonl'))
        if route == 'icu':
            directories = directories[:3]  # Stable case-ID order, not selected by outcome.
        runs = []
        for directory in directories:
            meta = json.loads((directory / 'run.json').read_text())
            case_id = meta['task']['id']
            steps = [json.loads(s) for s in (directory / 'trajectory.jsonl').read_text().splitlines()]
            result = json.loads((directory / 'result.json').read_text())
            if route == 'medenv':
                patient = meta['task']['context']['medenv']['ehr']['Patient_info']
                # The hidden case supplied to simulators is not the doctor's context.
                meta['task']['context'] = {'case_id': case_id}
                presentation = {'title': '问诊：' + TITLES[case_id], 'label': TITLES[case_id],
                                'patient': f"{patient['age']} 岁 · {'女' if patient['gender'] == 'F' else '男'}",
                                'patient_model': 'gemini-4-argon', 'exam_model': 'gemini-4-argon'}
            else:
                case = meta['task']['context']['case']
                presentation = {'title': 'ICU 巡视：评估未来 8 / 24 / 48 小时风险',
                                'label': f"ICU {case['stay_id']}", 'cutoff': case['cutoff']}
            run = clean({'id': ('medenv__' if route == 'medenv' else 'icu__') + case_id,
                         'metadata': meta, 'steps': steps, 'result': result,
                         'evaluation': evaluations[case_id], 'presentation': presentation})
            # Every clinical action and observation must exactly match the source.
            for original, exported in zip(steps, run['steps'], strict=True):
                for key in ['result', 'feedback', 'thinking', 'usage', 'duration_seconds']:
                    assert original.get(key) == exported.get(key), (case_id, key)
                assert original['assistant']['tool_calls'] == exported['assistant']['tool_calls']
            runs.append(run)
        bundle = {'version': 1, 'route': route, 'title': batch,
                  'source_batch': batch, 'summary': clean(json.loads((root / 'summary.json').read_text())),
                  'export_note': 'Provider response_items, local endpoints/paths and simulator-only case context omitted. Recorded clinical calls and observations unchanged.',
                  'runs': runs}
        dest = output / f'{route}.json'
        dest.write_text(json.dumps(bundle, ensure_ascii=False, allow_nan=False, separators=(',', ':')))
        print(f'{route}: {len(runs)} trajectories, {sum(len(r["steps"]) for r in runs)} steps, {dest.stat().st_size:,} bytes')

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('runs', type=Path)
    args = parser.parse_args()
    export(args.runs, Path(__file__).resolve().parents[1] / 'assets' / 'trajectories')
