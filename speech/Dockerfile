FROM python:3.12-slim
RUN pip install --no-cache-dir edge-tts==7.4.3
COPY server.py /server.py
USER nobody
CMD ["python", "/server.py"]
