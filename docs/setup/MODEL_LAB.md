# Model Lab

Open **Testing Lab → Model Lab**. Choose Heretic (trial count, first ranked Pareto result) or OBLITERATUS (method), a local model folder or public Hugging Face ID, and a new name. CPU is the default. Allow GPU only when capacity is available. Keep the desktop running until the job ends.

Use a trusted, unquantized Transformers checkpoint containing config.json, tokenizer files and model.safetensors or its complete indexed shards. The public downloader pins the resolved commit per run and copies an allowlist of files. Custom Python, pickle weights and custom auto maps are unsupported. Heretic also downloads calibration datasets. No Hub credentials are passed through. Separate Python environments isolate dependencies but do not sandbox third-party code.

Each run has its own folder under the configured models directory in `model-lab/runs`. Budget disk space for the copied input, edited checkpoint, F16 conversion and Ollama storage. A stop or crash can leave partial files. Only completed, validated results can be registered. **Save only** keeps the checkpoint for later. **Add to Ollama** retries conversion without repeating the edit. Unsupported architectures, tokenizer formats and insufficient memory can still prevent use. Check the log and retain the original for comparison.

Registration targets local Ollama only. Every new model gets a unique tag. Compatible pickers refresh on catalog changes. Active chats retain their choice. Image, embedding and vision-only features keep their existing capability requirements. An edited model may lose capabilities or safeguards. Review responses before enabling tools.

## Optional Windows setup

Use Python 3.13, uv and the repository root. Keep each environment separate from the backend. For CUDA 12.8 install torch 2.11.0 and torchvision 0.26.0 from the official PyTorch cu128 index first in the two editor environments. The converter only needs torch. Use the CPU index for CPU-only machines.

| Environment | Install with uv pip using that environment's Python |
| --- | --- |
| venv/lab-heretic | [Heretic 2.1.0](https://github.com/p-e-w/heretic/tree/4f89482c0d63f2552a582215939910f9f45a3e5f) |
| venv/lab-obliteratus | [OBLITERATUS 0.9.0](https://github.com/elder-plinius/OBLITERATUS/tree/b680081481de20f4a31175946b5210ccb9168637) without UI extras |
| venv/lab-gguf | transformers==4.57.6, numpy~=2.2.6, sentencepiece>=0.1.98,<0.3, protobuf>=4.21,<5 |

Extract [llama.cpp](https://github.com/ggml-org/llama.cpp/tree/7b923e60af99239b876f33c192b736623ab573cf) under `venv/lab-conversion/llama.cpp-7b923e60af99239b876f33c192b736623ab573cf`. Keep convert_hf_to_gguf.py, conversion, gguf-py and the license together. Run uv pip check in all three environments. Restart Workstation to pick up desktop and backend changes.
