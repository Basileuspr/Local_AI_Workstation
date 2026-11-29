const hints={
  steps:'More sampling steps can refine a result but take longer, with diminishing returns. Distilled models use their own short schedules. With image-to-image, change strength also determines how many steps actually run.',
  guidance:'Higher guidance pushes harder toward the prompt and can exaggerate color or artifacts. Lower guidance gives the model more freedom. The useful range depends on the model; more is not automatically better.',
  seed:'A seed chooses the starting noise. Reusing it helps compare settings with the same model and inputs; changing it explores variations. It does not guarantee identical people or scenes.',
  resolution:'Larger images use more memory and time. Width × height is the pixel count; doubling both makes four times as many pixels. Use the model’s preferred size and keep comparisons at the same size.',
  aspect:'Aspect ratio changes the shape and framing. A wider canvas allows more surroundings; a taller canvas allows more vertical detail. It can change the composition, even with the same seed.',
  strength:'Lower strength preserves more of the source. Higher strength gives the model more freedom to change it and can alter identity or layout. Very low strength also reduces the sampling work.',
  reference:'Higher reference influence follows reference appearance more strongly, but can copy unwanted details. Lower influence leaves more room for the prompt. Exact identity is not guaranteed.',
  control:'Higher control influence follows the supplied structure more strongly. Lower influence gives the model more freedom. Strong control can compete with the prompt or reference images.',
  lora:'Higher LoRA strength applies more of the trained character or style and can overemphasize it. Compare modest changes using a compatible base model and the same input.',
  frames:'More frames make a longer clip at the same FPS and increase generation work and memory use. Supported counts depend on the video model.',
  fps:'At a fixed frame count, higher FPS plays the clip faster and makes it shorter; it does not create extra frames. Planned duration is frames divided by FPS.',
  wait:'Allows larger canvases and the pipeline’s slower memory-saving mode. It permits extra work; it does not guarantee a successful or better result.',
  enlargement:'2× doubles each dimension and makes four times as many pixels; 4× makes sixteen times as many. Upscaling estimates detail and may alter fine textures.',
};
const labels={steps:'steps',guidance:'guidance',seed:'seed',resolution:'resolution',width:'resolution',height:'resolution','aspect ratio':'aspect',
  'change strength':'strength','denoising strength':'strength','reference influence':'reference','control influence':'control',
  'lora strength':'lora',frames:'frames','frames per second':'fps','longer waits':'wait','size multiplier':'enlargement'};
export function settingHint(setting,model) {
  const name=String(setting).toLowerCase().replace(/ \(.+\)$/,'');
  const key=labels[name]||name;
  const id=typeof model==='string'?model:model?.id;
  if(id==='qwen-image-2.1-turbo-q4'&&key==='steps')return 'This Qwen Turbo pipeline uses a fixed 8-step schedule. More steps do not belong to its supported recipe.';
  if(id==='qwen-image-2.1-turbo-q4'&&key==='guidance')return 'Qwen Turbo’s reviewed recipe uses guidance 1 and a blank negative prompt. Higher guidance is not the recommended starting recipe.';
  if(id==='wan2.2-i2v-14b-uncensored'&&key==='steps')return 'This Wan pipeline uses the configured steps for each of its two experts. Increasing the value increases work in both phases; the progress total can exceed this setting.';
  return hints[key]||null;
}
export function batchHint(key) {
  const explanation={seed:'A +1 seed increment explores a different starting noise for each image. It is variation, not a steadily increasing visual effect.',
    steps:'Each image adds this many sampling steps. Compare convergence and time with the seed fixed; extra steps may stop improving the result.',
    guidanceScale:'Each image changes guidance by this amount. Keep the seed fixed to compare prompt adherence and possible artifacts.',
    loraScale:'Each image changes the selected LoRA’s influence by this amount. Use a compatible adapter and keep other settings fixed.'}[key]||null;
  return explanation?`${explanation} Positive increments increase the value, negative increments decrease it, and zero keeps it fixed.`:null;
}
