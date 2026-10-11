# LocAI Studio — MASTER HANDOFF v4.8.3.1

## Critical fix
Blank page after Welcome was `model` undefined in `ReferenceToVideo` estimateCost (keep-alive mount). G0 first.

## Shipped
G0 + Welcome dual path + LoRA + local PromptDrawer + costs + timestamps + CompareVideo height  
+ Compare chat/generate settings in StudioRail (portal) + readout chips + Compare PromptDrawer + i2i ReferencePicker.

## Run
```
cd LocAI-studio_v4.8.3.1 && npm ci --ignore-scripts && npm run dev
```
