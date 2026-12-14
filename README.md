# Customer Support Assistant

This project preprocesses customer-support conversations, splits and tokenizes the
data, evaluates a baseline instruction-tuned model, and fine-tunes a LoRA adapter
with QLoRA.

## Setup

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Training requires a CUDA GPU with enough memory for
`meta-llama/Llama-3.2-3B-Instruct`, plus access to the gated model on Hugging Face.
Set `HF_TOKEN` before opening the fine-tuning notebook if required:

```bash
export HF_TOKEN="hf_..."
```

## Notebooks

1. `02_data_preprocessing.ipynb`
2. `03_data_splitting.ipynb`
3. `04_tokenization.ipynb`
4. `05_baseline_evaluation.ipynb`
5. `06_qlora_finetuning.ipynb`
6. `07_merge_export_model.ipynb`

The QLoRA notebook saves training checkpoints and the final adapter under
`outputs/qlora_customer_support/final_adapter/`. It also reloads the adapter and
runs generation smoke tests.

The merge notebook exports the adapter into a standalone BF16 model under
`outputs/qlora_customer_support/merged_bf16/` and compares its response with
the adapter model.