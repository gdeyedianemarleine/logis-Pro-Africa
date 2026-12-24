# Narration française · Piper, voix SIWIS (CC BY 4.0). Une phrase = un fichier.
# python3 voix.py <phrases.json> <modele.onnx> <dossier>
import json,sys,wave,re,pathlib
from piper import PiperVoice,SynthesisConfig
source,model,out=sys.argv[1:4]
SAY=[('CRM','C R M'),('OCR','O C R'),('QR','Q R'),('PDF','P D F'),('GPS','G P S'),('GNSS','G N S S'),('RTK','R T K'),('DXF','D X F'),('KML','K M L'),('MTN','M T N'),('TVA','T V A'),('A5','A cinq'),('A4','A quatre'),('Logis A I','Logis A-I'),('Wave','Ouève'),('Orange Money','Orange Monet'),('Mobile Money','Mobile Monet'),('WhatsApp','Ouatsap'),('Paystack','Pèstac'),('AutoCAD','Autocade'),('Google Earth','Gougueule Eurf'),('Edge','Edje'),('Chrome','Crome'),('PowerPoint','Pawère-point'),('Exports','Exports')]
voice=PiperVoice.load(model)
pathlib.Path(out).mkdir(parents=True,exist_ok=True)
for name,text in json.load(open(source,encoding='utf8')).items():
    for a,b in SAY:text=re.sub(r'\b'+re.escape(a)+r'\b',b,text)
    with wave.open(f'{out}/{name}.wav','wb') as f:voice.synthesize_wav(text,f,syn_config=SynthesisConfig(length_scale=1.04))
