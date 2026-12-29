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
## Run the app (Relay)

The web app is **Relay** (rename it in `web/lib/brand.ts`). It needs two terminals.

API, from the project root:

```powershell
venv\Scripts\python -m uvicorn api.main:app --port 8010
```

Web app, from `web/` (Node 20.9 or newer), then open <http://localhost:3000>:

```powershell
npm install
npm run dev
```

Set `API_URL` for the web app if the API runs elsewhere, for example on a GPU server.
The API has no authentication, so do not expose it to the internet as it is.

### Which engine answers

`ENGINE=auto` (default) uses the first model found: `MODEL_PATH`, then
`outputs/qlora_customer_support/merged_bf16/`, then `.../final_adapter/`.
With none of them it falls back to **dataset retrieval**: it classifies the intent
and returns the closest answer from the training split. The status line in the app
shows which one is running. `ENGINE=retrieval` forces the fallback.

To use the fine-tuned model, finish notebook 06 on a GPU and copy `final_adapter/`
(or `merged_bf16/` from notebook 07) into `outputs/qlora_customer_support/`.

## Checks

```powershell
venv\Scripts\python -m unittest discover tests
venv\Scripts\python -m src.evaluate router
venv\Scripts\python -m src.evaluate model --limit 100
```
