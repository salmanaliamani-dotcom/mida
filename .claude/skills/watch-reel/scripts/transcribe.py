"""Print a timestamped transcript of a 16 kHz mono WAV: transcribe.py MODEL_DIR WAV [LANG]"""
import sys
import wave

import numpy as np
import sherpa_onnx

model, path, lang = sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else ""
rec = sherpa_onnx.OfflineRecognizer.from_whisper(
    encoder=f"{model}/small-encoder.int8.onnx",
    decoder=f"{model}/small-decoder.int8.onnx",
    tokens=f"{model}/small-tokens.txt",
    language=lang,
    num_threads=4,
)
with wave.open(path) as w:
    rate = w.getframerate()
    audio = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768

pos, limit, window = 0, 28 * rate, rate // 10
while pos < len(audio):
    end = min(pos + limit, len(audio))
    if end < len(audio):
        # Whisper takes at most 30s: cut at the quietest moment of the last 8s.
        start = end - 8 * rate
        energy = (audio[start:end].reshape(-1, window) ** 2).mean(axis=1)
        end = start + int(energy.argmin()) * window + window // 2
    chunk = audio[pos:end]
    if len(chunk) > rate // 2 and np.abs(chunk).max() > 0.005:
        s = rec.create_stream()
        s.accept_waveform(rate, chunk)
        rec.decode_stream(s)
        print(f"[{pos / rate:.1f}s - {end / rate:.1f}s] {s.result.text.strip()}")
    pos = end
