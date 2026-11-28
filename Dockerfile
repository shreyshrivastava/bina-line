FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
ARG OLLAMA_URL=http://ollama:11434
ARG OLLAMA_MODEL=qwen2.5:1.5b
ARG TTS_URL=http://tts:8880
ENV OLLAMA_URL=$OLLAMA_URL OLLAMA_MODEL=$OLLAMA_MODEL TTS_URL=$TTS_URL
RUN npm run build
EXPOSE 3000
CMD ["npx", "vite", "preview", "--host", "0.0.0.0", "--port", "3000"]
