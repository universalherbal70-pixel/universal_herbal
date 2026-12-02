"""Generate the example funnel imported by the web dashboard."""

from pathlib import Path

import pandas as pd


def main() -> None:
    stages = pd.DataFrame(
        {
            "label": ["New leads", "Contacted", "Demo completed", "Proposal sent", "Closed won"],
            "count": [100, 60, 30, 15, 6],
        }
    )
    counts = stages["count"]
    stages["width"] = counts.div(counts.iloc[0]).mul(100)
    stages["conversionRate"] = counts.div(counts.shift().replace(0, float("nan")))

    output = Path(__file__).resolve().parents[1] / "lib" / "conversion-funnel.json"
    output.write_text(stages.to_json(orient="records", indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
