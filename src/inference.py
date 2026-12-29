import torch

from src.config import SYSTEM_PROMPT


def build_inputs(model, tokenizer, history):
    """Tokenize a conversation ([{role, content}, ...]) behind the system prompt."""
    messages = [{"role": "system", "content": SYSTEM_PROMPT}, *history]
    inputs = tokenizer.apply_chat_template(
        messages,
        tokenize=True,
        add_generation_prompt=True,
        return_tensors="pt",
        return_dict=True,
    )
    return {k: v.to(model.device) for k, v in inputs.items()}


def generate(model, tokenizer, prompt, max_new_tokens=200):
    """Greedy-decode a reply to a single customer message."""
    inputs = build_inputs(model, tokenizer, [{"role": "user", "content": prompt}])
    with torch.inference_mode():
        output = model.generate(
            **inputs,
            max_new_tokens=max_new_tokens,
            do_sample=False,
            pad_token_id=tokenizer.eos_token_id,
        )
    return tokenizer.decode(
        output[0, inputs["input_ids"].shape[1]:], skip_special_tokens=True
    ).strip()


def stream(model, tokenizer, history, stop_event, max_new_tokens=300):
    """Yield the reply piece by piece; set stop_event to cancel generation."""
    from threading import Thread

    from transformers import StoppingCriteria, StoppingCriteriaList, TextIteratorStreamer

    class Stop(StoppingCriteria):
        def __call__(self, input_ids, scores, **kwargs):
            return stop_event.is_set()

    inputs = build_inputs(model, tokenizer, history)
    streamer = TextIteratorStreamer(tokenizer, skip_prompt=True, skip_special_tokens=True)
    errors = []

    def run():
        try:
            with torch.inference_mode():
                model.generate(
                    **inputs,
                    streamer=streamer,
                    max_new_tokens=max_new_tokens,
                    do_sample=False,
                    pad_token_id=tokenizer.eos_token_id,
                    stopping_criteria=StoppingCriteriaList([Stop()]),
                )
        except Exception as error:  # surface it to the caller instead of hanging
            errors.append(error)
            streamer.end()

    thread = Thread(target=run, daemon=True)
    thread.start()
    try:
        yield from streamer
    finally:
        stop_event.set()
        thread.join()
    if errors:
        raise errors[0]
