import ImageGenerationSizing from './ImageGenerationSizing';
import { adjustNumber, seedMax } from "../imageSettingsControls";
import { MAX_IMAGE_STEPS, MAX_IMAGE_GUIDANCE } from "../imageGenerationLimits";
import ModelGuidance from './ModelGuidance';
import SettingHint from './SettingHint';

function NumberControl({ name, value, min, max, step = 1, increments, presets = [], onChange, random = false, model }) {
  return <div className="image-number-control">
    <label>{name}<input aria-label={name} type="number" min={min} max={max} step={step} value={value} placeholder={random ? "Random" : undefined} onChange={event => onChange(event.target.value)} /><SettingHint setting={name} model={model}/></label>
    {random && <button type="button" aria-pressed={value === ""} onClick={() => onChange("")}>Random seed</button>}
    <details className="image-number-shortcuts"><summary>{name} {presets.length ? 'presets & adjustments' : 'adjustments'}</summary>
    <div className="image-quick-buttons" role="group" aria-label={`${name} presets`}>
      {presets.map(preset => <button type="button" key={preset} onClick={() => onChange(preset)}>{preset}</button>)}
    </div>
    <div className="image-quick-buttons" role="group" aria-label={`Adjust ${name.toLowerCase()}`}>
      {[-1, 1].map(sign => increments.map(amount => <button type="button" key={sign * amount}
        aria-label={`${name} ${sign > 0 ? "plus" : "minus"} ${amount}`} onClick={() => onChange(adjustNumber(value, sign * amount, min, max))}>{sign > 0 ? "+" : "−"}{amount}</button>))}
    </div>
    </details>
  </div>;
}

export default function ImageSettingsControls({ settings, onChange, resolutionLimits, sourceSize, model }) {
  return <>
    <ModelGuidance kind="image" model={model||{id:settings.modelId}} current={settings} resolutionLimits={resolutionLimits} onApply={onChange}/>
    <ImageGenerationSizing width={settings.width} height={settings.height} allowLongWait={settings.allowLongWait} limits={resolutionLimits} onChange={onChange} sourceSize={sourceSize}/>
    <div className="image-settings-grid">
      <NumberControl name="Steps" model={model} value={settings.steps} min={1} max={MAX_IMAGE_STEPS} increments={[1, 5, 10, 15]} presets={[10, 20, 30, 40, 50, 60, 100, MAX_IMAGE_STEPS]} onChange={steps => onChange({ steps })} />
      <NumberControl name="Guidance" model={model} value={settings.guidanceScale} min={1} max={MAX_IMAGE_GUIDANCE} step={0.1} increments={[0.1, 0.5, 1, 2]} presets={[3, 5.5, 7, 10, 15, 20, 25, MAX_IMAGE_GUIDANCE]} onChange={guidanceScale => onChange({ guidanceScale })} />
      <NumberControl name="Seed" value={settings.seed} min={0} max={seedMax} increments={[1, 10, 100, 1000]} random onChange={seed => onChange({ seed })} />
    </div>

  </>;
}
