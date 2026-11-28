"""Synthetic desktop + HTTPS mobile gateway for Chromium QA. Temp data only."""
import asyncio
import hashlib
import io
import ipaddress
import json
import os
import shutil
from datetime import datetime, timedelta, timezone
from pathlib import Path

import uvicorn
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import NameOID
from fastapi import FastAPI
from fastapi.responses import StreamingResponse
from PIL import Image

work = Path(os.environ["LAW_MOBILE_QA_DIR"])
assert Path(os.environ["LAW_DATA_DIR"]).is_relative_to(work)
import main
from routes import image_generation
from routes.image_library import router as library_router
from routes.media_generation import router as media_router
from mobile_companion import routes as mobile_routes
from services import image_library, image_store, session_store, media_generation
from services.faces import bank
from mobile_companion.mobile_companion import MobileCompanion, MobileListen
from services.session_guard import SessionGuard


async def prepare(_kind):
    pass


async def chat(_request, _client):
    (work / "chat-request.json").write_text(json.dumps(_request.model_dump(), default=str))
    with (work / "chat-requests.jsonl").open('a', encoding='utf-8') as target:
        target.write(json.dumps(_request.model_dump(), default=str) + '\n')
    async def stream():
        if _request.messages[-1].content == 'First queued turn':
            while not (work / 'release-chat-jobs').exists():
                await asyncio.sleep(.05)
        for word in "A response streamed from your desktop.".split(" "):
            await asyncio.sleep(.4)
            yield "data: " + json.dumps({"token": word + " ", "done": False}) + "\n\n"
        yield "data: " + json.dumps({"token": "\n```python\n  print('hello')\n```", "done": True,
            "context_usage": {"output_reserve": _request.options.num_predict, "generated_tokens": 32}}) + "\n\n"
    return StreamingResponse(stream(), media_type="text/event-stream")


def generate(request, *args, **kwargs):
    import time
    if os.environ.get("LAW_MOBILE_QA_HOLD_IMAGES") == "1":
        deadline = time.monotonic() + 60
        while not (work / "release-image-jobs").exists():
            if time.monotonic() > deadline:
                raise RuntimeError("Image queue fixture was not released")
            time.sleep(.05)
    time.sleep(1)
    (work / "image-request.json").write_text(json.dumps(request.model_dump(), default=str))
    data = io.BytesIO()
    Image.new("RGB", (request.width, request.height), "#427c83").save(data, "PNG")
    return {"filename": "Mobile creation.png", "image_ref": image_store.put_bytes(data.getvalue()), "seed": 42}


main._chat = chat
main.prepare_runtime = image_generation.prepare_runtime = prepare
image_generation._generate_image = generate
desktop = FastAPI()
desktop.add_middleware(SessionGuard)
desktop.post("/chat")(main.chat)
desktop.post("/chat/stop/{request_id}")(main.stop_chat)
desktop.get("/health")(lambda: {"ok": True})
desktop.get("/models")(lambda: {"models": [
    {"name":"Fixture chat model","digest":"first","context_length":8192,"trained_context_length":32768,
     "thinking":{"values":[False,True],"default":False}},
    {"name":"Alternate chat model","digest":"second","context_length":4096,"trained_context_length":8192},
    {"name":"qwen3.5:9b","digest":"6488c96fa5fa-fixture","context_length":8192,"trained_context_length":32768,
     "thinking":{"values":[False,True],"default":False}}]})
# Register fixture discovery before included routes, which FastAPI may defer.
desktop.get("/image-generation/models")(lambda: {"models": [{"id": "fixture-image", "name": "Fixture image model"}],
    "loras": [{"id": "fixture-adapter", "name": "Fixture adapter", "base_model_id": "fixture-image"}], "runtime": {"ready": True}})
media_models = [dict(id='qwen-image-2.1-turbo-q4',name='Fixture reference image',kind='image',family='qwen-image',
    ready=True,reference_mode='optional',steps=8,fixed_steps=8,guidance=1),
    dict(id='fixture-wan',name='Fixture video',kind='video',family='wan2.2-5b',ready=True,
    reference_mode='required',steps=50,guidance=6)]
desktop.get('/media-generation/models')(lambda:{'models':media_models,'runtime_ready':True})
def media_validate(request):
    from services.generation_reference import reference_bytes
    for reference in request['references']:
        reference_bytes(reference)
    return next(item for item in media_models if item['id']==request['model_id'])
def media_generate(request,directory,cancel,progress):
    import time
    import av
    (work/'media-request.json').write_text(json.dumps(request))
    progress('Sampling',4,8,seconds_per_step=.1)
    time.sleep(1)
    if request['model_id']=='qwen-image-2.1-turbo-q4':
        Image.new('RGB',(512,512),'#427c83').save(directory/'output.png')
        return 'output.png'
    with av.open(str(directory/'output.webm'),'w') as container:
        stream=container.add_stream('libvpx',rate=12)
        stream.width=stream.height=64
        stream.pix_fmt='yuv420p'
        for index in range(12):
            frame=av.VideoFrame.from_image(Image.new('RGB',(64,64),(index*20,120,160)))
            for packet in stream.encode(frame): container.mux(packet)
        for packet in stream.encode(): container.mux(packet)
    return 'output.webm'
media_generation.validate_request=media_validate
media_generation.generate=media_generate
media_generation.prepare_runtime=prepare
from services.image_generation import manager as fixture_image_manager
fixture_image_manager.unload_for_training=lambda:None
desktop.include_router(image_generation.router)
desktop.include_router(media_router)
desktop.include_router(library_router)
desktop.include_router(mobile_routes.router)


@desktop.post('/qa/character-reference')
def seed_character_reference():
    data = io.BytesIO()
    Image.new('RGB', (256, 256), 'green').save(data, 'PNG')
    value = image_library.import_image(data.getvalue(), 'Phone character reference.png', origin={'kind': 'generated'})
    return {'id': value['id']}


@desktop.post('/qa/character-edit/{character_id}')
def desktop_character_edit(character_id: str):
    bank.update_character(character_id, notes='Desktop edit during phone draft')
    return {'saved': True}

session = session_store.create_session("Weekend ideas")
session_store.append_messages(session["id"], [{"id": "welcome", "role": "assistant", "content": "What would you like to explore today?"}])
for index, color in enumerate(("#a9b9a2", "#bb866c", "#547f91", "#d1bba0", "#7d8d78", "#bd9d97")):
    data = io.BytesIO()
    Image.new("RGB", (1200, 800), color).save(data, "PNG")
    session_store.append_messages(session["id"], [{"id": f"picture-{index}", "role": "assistant", "content": f"Study {index + 1}",
        "generatedImages": [{"id": f"image-{index}", "name": f"Color study {index + 1}.png", "src": image_store.put_bytes(data.getvalue())}]}])
original = data.getvalue()

key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "Mobile QA fixture")])
now = datetime.now(timezone.utc)
cert = (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key())
    .serial_number(x509.random_serial_number()).not_valid_before(now - timedelta(minutes=1))
    .not_valid_after(now + timedelta(days=1))
    .add_extension(x509.SubjectAlternativeName([x509.IPAddress(ipaddress.ip_address("127.0.0.1"))]), False)
    .sign(key, hashes.SHA256()))
cert_path, key_path = work / "fixture.pem", work / "fixture.key"
cert_path.write_bytes(cert.public_bytes(serialization.Encoding.PEM))
key_path.write_bytes(key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()))
origin = "https://127.0.0.1:" + os.environ["LAW_MOBILE_QA_PORT"]
assets = Path(os.environ.get("LAW_MOBILE_BUILD_DIR") or Path(__file__).resolve().parents[3] / "dist" / "mobile")
if not os.environ.get("LAW_MOBILE_QA_PROJECT"):
    isolated_assets = work / "build" / "mobile"
    shutil.copytree(assets, isolated_assets)
    assets = isolated_assets
mobile = MobileCompanion(work / "mobile", "http://127.0.0.1:" + os.environ["LAW_PORT"],
    os.environ["LAW_SESSION_TOKEN"], assets)
if os.environ.get('LAW_MOBILE_QA_PROJECT'):
    from mobile_companion.mobile_updates import MobileUpdates
    project = Path(os.environ['LAW_MOBILE_QA_PROJECT']).resolve()
    assert project.is_relative_to(work.resolve())
    mobile.updates = MobileUpdates(project / 'dist/mobile', work / 'mobile', project=project)
mobile_routes._instance = mobile
mobile.start(MobileListen(origin=origin, address="127.0.0.1", port=int(os.environ["LAW_MOBILE_QA_PORT"]),
    certificate=str(cert_path), private_key=str(key_path)))
(work / "ready.json").write_text(json.dumps({"origin": origin, "code": mobile.invitation()["code"], "session_id": session["id"],
    "fingerprint": cert.fingerprint(hashes.SHA256()).hex(), "download_sha256": hashlib.sha256(original).hexdigest()}))
try:
    uvicorn.run(desktop, host="127.0.0.1", port=int(os.environ["LAW_PORT"]), access_log=False, proxy_headers=False, lifespan="off")
finally:
    mobile.stop(force=True)
