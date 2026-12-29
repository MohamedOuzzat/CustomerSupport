"""Score the assistant on the held-out test split.

    python -m src.evaluate router              # intent accuracy (CPU, seconds)
    python -m src.evaluate model --limit 100   # ROUGE of the fine-tuned model (GPU advised)
"""
import argparse

import pandas as pd

from src.config import DATA_DIR


def evaluate_router(test):
    from src.router import Router

    router = Router()
    predicted = router.pipeline.predict(test.instruction)
    print(f"Intent accuracy on {len(test)} test messages: {(predicted == test.intent).mean():.3f}")


def evaluate_model(test):
    from rouge_score import rouge_scorer

    from api.engines import ModelEngine, model_path
    from src.inference import generate

    path = model_path()
    if path is None:
        raise SystemExit("No model found. Train (notebook 06) or set MODEL_PATH.")
    engine = ModelEngine(path)
    scorer = rouge_scorer.RougeScorer(["rouge1", "rougeL"], use_stemmer=True)
    scores = []
    for row in test.itertuples():
        reply = generate(engine.model, engine.tokenizer, row.instruction)
        scores.append({k: v.fmeasure for k, v in scorer.score(row.response, reply).items()})
    print(f"{path} on {len(test)} test messages")
    print(pd.DataFrame(scores).mean().round(3).to_string())


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("what", choices=["router", "model"])
    parser.add_argument("--limit", type=int)
    args = parser.parse_args()
    test = pd.read_csv(DATA_DIR / "test.csv").dropna()
    if args.limit:
        test = test.sample(min(args.limit, len(test)), random_state=42)
    {"router": evaluate_router, "model": evaluate_model}[args.what](test)
