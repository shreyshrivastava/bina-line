FROM python:3.11-slim
RUN pip install --no-cache-dir kokoro-onnx==0.6.1 soundfile
# model is baked into the image: no download when the container starts
ADD https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.int8.onnx /models/
ADD https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin /models/
COPY server.py /app/server.py
EXPOSE 8880
CMD ["python", "/app/server.py"]
