"""PEFT LoRA training for the evolving persona.

A transliteration of the recipe the shipped nekoqa adapter was trained
with (adapters/.../train_meta.json + USAGE.md: assistant-only loss,
q/k/v/o/gate/up/down targets, dropout 0.05), scaled down for a small
incremental corpus: r=8, alpha=16, 1 epoch, lr 2e-4, bf16, MPS.

Batch size 1 with gradient accumulation keeps peak memory low enough for
an 8 GB Mac; a 1B model over <=2000 short exchanges trains in minutes.

torch/transformers/peft are imported inside run_training() so the pytest
suite (dataset shaping + eval scoring) never needs the 2 GB runtime.
"""

from __future__ import annotations

import os

GRAD_ACC = 8
TARGET_MODULES = ["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"]


def resolve_base(base_model: str) -> tuple[str, dict]:
    """Split a base-model spec into from_pretrained() args.

    Accepts three forms so the user can train against whatever they already
    have: an HF repo id, a local HF directory, or a local .gguf file. The
    GGUF form is the one that matters in practice — the app has already
    downloaded a .gguf to chat with, so training needs no second copy of
    the weights. transformers dequantizes it on load, which works because
    MiniCPM5 is plain LlamaForCausalLM; a GGUF whose architecture is not in
    transformers' GGUF_CONFIG_MAPPING raises there with a clear message.
    """
    if str(base_model).lower().endswith(".gguf"):
        path = os.path.abspath(base_model)
        directory, filename = os.path.split(path)
        return directory, {"gguf_file": filename}
    return base_model, {}


def run_training(records, base_model: str, out_dir: str, *, init_adapter: str | None = None,
                 base_spec_dir: str | None = None,
                 epochs: float = 1.0, lora_r: int = 8, lora_alpha: int = 16,
                 lr: float = 2e-4, max_length: int = 1536, progress=lambda *_: None) -> str:
    import torch
    from transformers import AutoModelForCausalLM, AutoTokenizer
    from peft import LoraConfig, PeftModel, get_peft_model

    device = "mps" if torch.backends.mps.is_available() else "cpu"
    src, base_kw = resolve_base(base_model)
    tok = AutoTokenizer.from_pretrained(src, trust_remote_code=True, **base_kw)
    # ponytail: dequantizing a Q8_0 1B transiently costs ~4.5 GB before the
    # bf16 cast lands. Fine for a 1B on 8 GB; stream the state dict if a
    # larger base model ever becomes the default.
    model = AutoModelForCausalLM.from_pretrained(
        src, trust_remote_code=True, torch_dtype=torch.bfloat16, **base_kw,
    )
    model = model.to(torch.bfloat16)

    # convert_lora_to_gguf.py needs the base model's config.json (and
    # tokenizer, for vocab checks) but not its weights. Writing them here
    # keeps the whole convert step local — otherwise it re-downloads the
    # config from the hub via --base-model-id.
    if base_spec_dir:
        os.makedirs(base_spec_dir, exist_ok=True)
        model.config.save_pretrained(base_spec_dir)
        try:
            tok.save_pretrained(base_spec_dir)
        except Exception:  # noqa: BLE001 — config alone is enough to convert
            pass

    if init_adapter:
        # Continuity: each generation starts from the previous one's
        # weights, so the persona accumulates rather than resets.
        model = PeftModel.from_pretrained(model, init_adapter, is_trainable=True)
    else:
        model = get_peft_model(model, LoraConfig(
            r=lora_r, lora_alpha=lora_alpha, lora_dropout=0.05,
            target_modules=TARGET_MODULES, task_type="CAUSAL_LM",
        ))
    model.to(device)
    model.train()

    def encode(rec):
        # Assistant-only loss: prompt tokens are masked to -100.
        msgs = [{"role": "user", "content": rec["user"]}]
        try:
            prompt = tok.apply_chat_template(
                msgs, tokenize=False, add_generation_prompt=True, enable_thinking=False,
            )
        except TypeError:  # tokenizer without enable_thinking kwarg
            prompt = tok.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True)
        full = prompt + rec["assistant"] + (tok.eos_token or "")
        prompt_len = len(tok(prompt, add_special_tokens=False).input_ids)
        ids = tok(full, add_special_tokens=False).input_ids[:max_length]
        labels = list(ids)
        for i in range(min(prompt_len, len(labels))):
            labels[i] = -100
        return ids, labels

    encoded = [encode(r) for r in records]
    encoded = [(i, l) for i, l in encoded if any(x != -100 for x in l)]
    if not encoded:
        raise ValueError("no trainable tokens in dataset")

    opt = torch.optim.AdamW((p for p in model.parameters() if p.requires_grad), lr=lr)
    steps_total = max(1, int(len(encoded) * epochs))
    step = 0
    opt.zero_grad()
    for _epoch in range(int(max(1, round(epochs)))):
        for ids, labels in encoded:
            if step >= steps_total:
                break
            input_ids = torch.tensor([ids], device=device)
            label_t = torch.tensor([labels], device=device)
            out = model(input_ids=input_ids, labels=label_t)
            (out.loss / GRAD_ACC).backward()
            step += 1
            if step % GRAD_ACC == 0:
                opt.step()
                opt.zero_grad()
            if step % 25 == 0 or step == steps_total:
                progress(step, steps_total, float(out.loss.detach()))
    opt.step()

    model.save_pretrained(out_dir)
    return out_dir
