"""Picks what writes the replies: the fine-tuned model, or dataset retrieval."""
import os
import re
import threading
from pathlib import Path

from src.config import ADAPTER_DIR, HF_TOKEN, MERGED_DIR


def model_path():
    """Explicit MODEL_PATH first, then the merged export, then the LoRA adapter."""
    if os.getenv("MODEL_PATH"):
        return os.getenv("MODEL_PATH")
    if (Path(MERGED_DIR) / "config.json").exists():
        return MERGED_DIR
    if (Path(ADAPTER_DIR) / "adapter_config.json").exists():
        return ADAPTER_DIR
    return None


class RetrievalEngine:
    name = "retrieval"
    label = "Dataset retrieval"

    def stream(self, history, routed, stop_event):
        yield from re.findall(r"\S+\s*", routed["answer"])


class ModelEngine:
    name = "model"

    def __init__(self, path):
        import torch
        from transformers import AutoModelForCausalLM, AutoTokenizer

        if (Path(path) / "adapter_config.json").exists():
            from peft import AutoPeftModelForCausalLM as Loader
        else:
            Loader = AutoModelForCausalLM

        self.label = f"Llama 3.2 3B ({Path(path).name})"
        self.tokenizer = AutoTokenizer.from_pretrained(path, token=HF_TOKEN)
        self.model = Loader.from_pretrained(
            path,
            dtype=torch.bfloat16,
            device_map="auto" if torch.cuda.is_available() else "cpu",
            token=HF_TOKEN,
        ).eval()
        self.lock = threading.Lock()  # one generation at a time

    def stream(self, history, routed, stop_event):
        from src.inference import stream

        with self.lock:
            yield from stream(self.model, self.tokenizer, history, stop_event)


def load_engine():
    """ENGINE=auto (default) | model | retrieval"""
    mode = os.getenv("ENGINE", "auto").lower()
    path = model_path()
    if mode == "retrieval" or (mode == "auto" and path is None):
        return RetrievalEngine()
    if path is None:
        raise RuntimeError(f"ENGINE=model but no model found in {MERGED_DIR} or {ADAPTER_DIR}")
    return ModelEngine(path)
