"""Automatic masks: transient inputs, model integrity, CPU bounds and failures."""
import io
import asyncio
import threading
from pathlib import Path
import numpy as np
import pytest
from PIL import Image
from fastapi import FastAPI
from fastapi import UploadFile
from fastapi.testclient import TestClient
from services import automatic_masks as masks


def picture():
    output=io.BytesIO()
    Image.new('RGBA',(40,20),(30,60,90,100)).save(output,'PNG')
    output.seek(0)
    return output


@pytest.fixture
def prediction(monkeypatch, tmp_path):
    def assets(name, *, verify_hashes):
        assert name=='u2net-mask' and verify_hashes
        return tmp_path
    monkeypatch.setattr(masks,'require_assets',assets)
    def predict(image, path):
        assert image.size==(320,320) and image.mode=='RGB'
        assert path==tmp_path/'u2net.onnx'
        result=np.zeros((320,320),dtype=np.float32)
        result[80:240,80:240]=.8
        return result
    monkeypatch.setattr(masks,'_predict',predict)
    return tmp_path


def test_review_mask_is_grayscale_png_and_saves_no_image(prediction):
    output=masks.subject_mask(picture())
    with Image.open(io.BytesIO(output)) as image:
        assert image.size==(320,320) and image.mode=='L'
        assert image.getpixel((0,0))==0 and image.getpixel((160,160))==255
    assert not list(prediction.iterdir())


@pytest.mark.parametrize('value',[np.ones((320,320)), np.zeros((10,10)), np.full((320,320),np.nan)])
def test_invalid_or_indistinct_prediction_does_not_select_whole_image(prediction,monkeypatch,value):
    monkeypatch.setattr(masks,'_predict',lambda *_: value)
    with pytest.raises(ValueError):masks.subject_mask(picture())
    assert not masks._inference_lock.locked()


def test_corrupt_image_and_missing_model_release_lock(prediction,monkeypatch):
    with pytest.raises(ValueError,match='decoded'):masks.subject_mask(io.BytesIO(b'not an image'))
    def missing(*_,**__):raise ValueError('Install u2net-mask')
    monkeypatch.setattr(masks,'require_assets',missing)
    with pytest.raises(ValueError,match='Install'):masks.subject_mask(picture())
    assert not masks._inference_lock.locked()


def test_only_one_model_session_can_run(prediction):
    with masks._inference_lock:
        with pytest.raises(masks.MaskBusy):masks.subject_mask(picture())


def test_mask_endpoint_is_no_store_and_reports_busy(prediction):
    from routes.image_workflows import router
    app=FastAPI();app.include_router(router)
    client=TestClient(app)
    result=client.post('/image-workflows/automatic-mask',files={'file':('source.png',picture(),'image/png')})
    assert result.status_code==200 and result.headers['cache-control']=='no-store'
    assert result.headers['content-type']=='image/png'
    with masks._inference_lock:
        result=client.post('/image-workflows/automatic-mask',files={'file':('source.png',picture(),'image/png')})
        assert result.status_code==409
    result=client.post('/image-workflows/automatic-mask',files={'file':('source.png',b'bad','image/png')})
    assert result.status_code==422


def test_runtime_is_cpu_only_bounded_and_nonspinning(monkeypatch):
    import onnxruntime as ort
    observed={}
    class Session:
        def __init__(self,path,sess_options,providers):
            observed.update(path=path,options=sess_options,providers=providers)
        def get_inputs(self):return [type('Input',(),{'name':'input'})()]
        def get_outputs(self):return [type('Output',(),{'name':'output'})()]
        def run(self,names,inputs):
            assert names==['output'] and inputs['input'].shape==(1,3,320,320)
            assert np.isfinite(inputs['input']).all()
            return [np.zeros((1,1,320,320),dtype=np.float32)]
    monkeypatch.setattr(ort,'InferenceSession',Session)
    masks._predict(Image.new('RGB',(320,320),'black'),Path('model.onnx'))
    assert observed['providers']==['CPUExecutionProvider']
    assert observed['options'].intra_op_num_threads==2 and observed['options'].inter_op_num_threads==1
    assert observed['options'].get_session_config_entry('session.intra_op.allow_spinning')=='0'


def test_cancelled_mask_keeps_upload_open_until_decoder_finishes(monkeypatch):
    from routes.image_workflows import automatic_mask
    started, release, finished = threading.Event(), threading.Event(), threading.Event()
    observed = {}

    def decode(stream):
        started.set()
        try:
            assert release.wait(5), 'Test did not release the decoder'
            observed['closed_during_decode'] = stream.closed
            return b'mask'
        finally:
            finished.set()

    monkeypatch.setattr(masks, 'subject_mask', decode)

    async def scenario():
        upload = UploadFile(file=picture(), filename='fixture.png')
        task = asyncio.create_task(automatic_mask(upload))
        try:
            assert await asyncio.to_thread(started.wait, 3)
            task.cancel()
            await asyncio.sleep(.02)
            task.cancel()  # Repeated shutdown cancellation must also retain ownership.
            await asyncio.sleep(.02)
            closed_before_release = upload.file.closed
        finally:
            release.set()
            with pytest.raises(asyncio.CancelledError):
                await task
            assert await asyncio.to_thread(finished.wait, 3)
        assert not closed_before_release
        assert not observed['closed_during_decode']
        assert upload.file.closed

    asyncio.run(scenario())
