"""Run: python -m tests.evaluate  (uses your Groq quota). Review the draft labels first."""
import json, time
from api.index import graph, gate

found = {"confirmed": [0, 0], "unclear": [0, 0]}
for n, line in enumerate(open("tests/requests.jsonl", encoding="utf-8"), 1):
    case = json.loads(line)
    try: out = graph.invoke({"text": case["text"]})
    except RuntimeError as e: print(n, "failed:", e); continue
    spans = {"confirmed": [i["span"] for i in out["stated"] if i["label"] == "Confirmed"],
             "unclear": [s for u in out["unclear"] for s in u["spans"]]}
    for kind, got in spans.items():
        for phrase in case[kind]:
            a, b = gate(case["text"], phrase)
            found[kind][0] += any(s < b and e > a for s, e in got); found[kind][1] += 1
    print(n, "done", found, flush=True)
    time.sleep(30)  # free-tier token limit
print("matched / expected:", found)
