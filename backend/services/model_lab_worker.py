"""Run inside one engine's isolated interpreter. Only stage plain checkpoint files."""
import json
import os
from pathlib import Path
import re
import shutil
import sys
import tempfile

ASSET = re.compile(
    r"model(?:-\d+-of-\d+)?\.safetensors|model\.safetensors\.index\.json|"
    r"(?:config|generation_config|tokenizer|tokenizer_config|added_tokens|special_tokens_map|"
    r"vocab|processor_config|preprocessor_config|chat_template)\.json|"
    r"tokenizer\.model|merges\.txt|chat_template\.jinja"
)


def validate(folder):
    config = json.loads((folder / "config.json").read_text(encoding="utf8"))
    if config.get("auto_map") or config.get("quantization_config"):
        raise ValueError("Use a standard, unquantized checkpoint without custom code.")
    tokenizer = folder / "tokenizer_config.json"
    if tokenizer.exists() and json.loads(tokenizer.read_text(encoding="utf8")).get("auto_map"):
        raise ValueError("Custom tokenizers are disabled.")
    if not any((folder / f).is_file() for f in ("tokenizer.json", "tokenizer.model", "vocab.json")):
        raise ValueError("Missing tokenizer files.")
    index = folder / "model.safetensors.index.json"
    names = set(json.loads(index.read_text(encoding="utf8"))["weight_map"].values()) if index.exists() else {"model.safetensors"}
    if not names or any(not ASSET.fullmatch(n) or not n.endswith(".safetensors")
                        or not (folder / n).is_file() for n in names):
        raise ValueError("Incomplete SafeTensors weights or unsafe shard name.")


def stage(source, dest):
    dest.mkdir()
    if Path(source).is_absolute():
        files = [p for p in Path(source).iterdir() if ASSET.fullmatch(p.name) and p.is_file()]
        if shutil.disk_usage(dest).free < sum(p.stat().st_size for p in files) * 2:
            raise ValueError("Free space must cover the staged copy and output.")
        for path in files:
            shutil.copyfile(path, dest / path.name)
    else:
        from huggingface_hub import HfApi, hf_hub_download
        info = HfApi(token=False).model_info(source, files_metadata=True)
        files = [f for f in info.siblings if ASSET.fullmatch(f.rfilename)]
        print(f"Downloading {source} at {info.sha}", flush=True)
        if shutil.disk_usage(dest).free < sum(f.size or 0 for f in files) * 2:
            raise ValueError("Insufficient space for the download and output.")
        for file in files:
            hf_hub_download(source, file.rfilename, revision=info.sha, local_dir=dest, token=False)
    validate(dest)


def arguments(engine, source, output, preset):
    if engine == "heretic":
        return ["heretic", "--model", str(source), "--n-trials", preset,
                "--trial-index", "0", "--model-action", "save", "--export-strategy", "merge",
                "--save-directory", str(output)]
    return ["obliteratus", "obliterate", str(source), "--method", preset, "--output-dir", str(output)]


def main(engine, source, preset):
    output = Path.cwd() / "result"
    with tempfile.TemporaryDirectory(dir=Path.cwd(), prefix="input-") as tmp:
        folder = Path(tmp) / "source"
        print("Preparing isolated input", flush=True)
        stage(source, folder)
        os.environ["HF_HUB_OFFLINE"] = "1" if engine == "obliteratus" else "0"
        sys.argv = arguments(engine, folder, output, preset)
        print(f"Starting {engine}", flush=True)
        if engine == "heretic":
            # Heretic builds questionary menus even with all answers supplied.
            from prompt_toolkit.application import create_app_session
            from prompt_toolkit.input import DummyInput
            from prompt_toolkit.output import DummyOutput
            from heretic.main import main as run
            with create_app_session(input=DummyInput(), output=DummyOutput()):
                code = run()
        else:
            from obliteratus.cli import main as run
            code = run()
        # Newer Transformers may omit the SentencePiece vocabulary at export.
        if not code and output.is_dir() and (folder / "tokenizer.model").is_file() and not (output / "tokenizer.model").exists():
            shutil.copyfile(folder / "tokenizer.model", output / "tokenizer.model")
        sys.exit(code)


if __name__ == "__main__":
    main(*sys.argv[1:])
