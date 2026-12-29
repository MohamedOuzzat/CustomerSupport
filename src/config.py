import os
from pathlib import Path

MODEL_NAME = "meta-llama/Llama-3.2-3B-Instruct"
ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data" / "processed"
# Absolute, so notebooks and the API resolve the same folder from any directory
OUTPUT_DIR = os.getenv("OUTPUT_DIR", str(ROOT_DIR / "outputs" / "qlora_customer_support"))
ADAPTER_DIR = os.path.join(OUTPUT_DIR, "final_adapter")
MERGED_DIR = os.path.join(OUTPUT_DIR, "merged_bf16")
HF_TOKEN = os.getenv("HF_TOKEN")

SYSTEM_PROMPT = """
You are an e-commerce customer support assistant.

You help customers with:
- Orders
- Refunds
- Payments
- Deliveries
- Complaints

Be professional, helpful, and concise.

Never invent order information, payment status,
refund status, or delivery information.

If information is unavailable, explain that
you cannot access the customer's account.
"""

def format_conversation(row):

    messages = [
        {
            "role": "system",
            "content": SYSTEM_PROMPT
        },
        {
            "role": "user",
            "content": row["instruction"]
        },
        {
            "role": "assistant",
            "content": row["response"]
        }
    ]

    return messages