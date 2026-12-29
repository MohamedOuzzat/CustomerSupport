"""Intent routing and dataset retrieval, trained on the processed training split.

It labels every customer message with a category/intent, and doubles as the
lightweight engine used when no fine-tuned model is available on this machine.
"""
import re

import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline, make_union

from src.config import DATA_DIR

FALLBACK = (
    "I'm not sure I can help with that one. I can assist with orders, refunds, "
    "payments, deliveries, invoices, your account and complaints. "
    "Could you tell me a bit more about what you need?"
)
MIN_SIMILARITY = 0.25
MIN_CONFIDENCE = 0.3
GREETING = "Hello! I can help with orders, refunds, payments, deliveries and your account. What do you need?"


class Router:
    def __init__(self, path=DATA_DIR / "train.csv"):
        self.data = pd.read_csv(path).dropna().reset_index(drop=True)
        features = make_union(
            TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True),
            TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), min_df=3, sublinear_tf=True),
        )
        self.matrix = features.fit_transform(self.data.instruction)
        self.features = features
        classifier = LogisticRegression(C=10, max_iter=300).fit(self.matrix, self.data.intent)
        self.pipeline = make_pipeline(features, classifier)
        self.categories = dict(zip(self.data.intent, self.data.category))

    def route(self, message):
        """Return the routing decision and the closest dataset answer."""
        vector = self.features.transform([message])
        classifier = self.pipeline[-1]
        probabilities = classifier.predict_proba(vector)[0]
        best = probabilities.argmax()
        intent = classifier.classes_[best]

        # Both TF-IDF blocks are L2-normalised, so the dot product of two rows is in [0, 2]
        similarity = (self.matrix @ vector.T).toarray().ravel() / 2
        similarity[self.data.intent.values != intent] = -1
        row = similarity.argmax()
        greeting = re.fullmatch(r"(?i)\s*(hi|hello|hey|good (morning|afternoon|evening))[\s!.]*", message)
        known = (
            not greeting
            and probabilities[best] >= MIN_CONFIDENCE
            and similarity[row] >= MIN_SIMILARITY
        )
        return {
            "intent": intent if known else None,
            "category": self.categories[intent] if known else None,
            "confidence": round(float(probabilities[best]), 3) if known else None,
            "answer": self.data.response[row] if known else GREETING if greeting else FALLBACK,
        }

    def topics(self, examples=3):
        """Categories with their intents and a few short, clean example questions."""
        clean = self.data[
            self.data.instruction.str.len().between(25, 70)
            & ~self.data.instruction.str.contains("{", regex=False)
            & self.data.instruction.str.match(r"(?i)(how|i want|i need|can|where|help)")
        ]
        topics = {}
        for intent, category in sorted(self.categories.items()):
            found = clean[clean.intent == intent].instruction.head(examples)
            topics.setdefault(category, []).append(
                {"intent": intent, "examples": [q[0].upper() + q[1:] for q in found]}
            )
        return [{"category": c, "intents": i} for c, i in sorted(topics.items())]
